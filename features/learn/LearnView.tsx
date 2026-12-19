"use client";
import { Vocabulary } from "../reader/vocabulary/Vocabulary";
import Link from "next/link";
import { read, write } from "@/features/account/storage";

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Ear,
  LockKeyhole,
  RotateCcw,
  Waves,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "./LearnView.module.css";

type Question = {
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
};

type Lesson = {
  id: string;
  topic: string;
  title: string;
  icon: typeof BookOpen;
  color: string;
  example: string;
  exampleLabel: string;
  introduction: string;
  exercise: string;
  reference?: { label: string; url: string };
  questions: Question[];
};

const lessons: Lesson[] = [
  {
    id: "makharij",
    topic: "Foundation",
    title: "Where bā and mīm begin",
    icon: Ear,
    color: "mint",
    example: "بَ · مَ",
    exampleLabel: "Bā and mīm with fatḥah",
    introduction:
      "A makhraj is where a letter is formed. To begin bā or mīm, bring the two lips together.",
    exercise:
      "Say bā and mīm with a short ‘a’ sound. Notice how your lips come together at the start of each letter.",
    reference: {
      label: "Read about articulation points",
      url: "https://schools.macnet.ca/alotrojah/wp-content/uploads/sites/10/2019/10/14-Makharij-L2A-E.pdf#page=5",
    },
    questions: [
      {
        prompt: "What do you bring together to start bā?",
        options: [
          "Your upper teeth",
          "Your two lips",
          "Your tongue and palate",
        ],
        answer: "Your two lips",
        explanation: "Bā begins where the two lips meet.",
      },
      {
        prompt: "Which letter also starts with the two lips closed?",
        options: ["Mīm", "Lām", "Sīn"],
        answer: "Mīm",
        explanation: "Mīm also starts where the two lips meet.",
      },
    ],
  },
  {
    id: "madd",
    topic: "Tajwid",
    title: "Madd Asli and the natural stretch",
    icon: Waves,
    color: "amber",
    example: "قَالَ",
    exampleLabel: "An example of natural madd",
    introduction:
      "Madd Asli is the natural lengthening of a vowel for two counts. In this example, the alif after a fatḥah stretches the ‘a’ sound.",
    exercise:
      "Tap an even beat. Say qāla while holding the first vowel for two taps. Keep the final vowel short.",
    reference: {
      label: "See more natural madd examples",
      url: "https://qul.tarteel.ai/tajweed_rule/madda_normal",
    },
    questions: [
      {
        prompt: "How long is the natural stretch?",
        options: ["One count", "Four counts", "Two counts"],
        answer: "Two counts",
        explanation:
          "Madd Asli lasts two counts at the pace of your recitation.",
      },
      {
        prompt: "What lengthens the first vowel in qāla?",
        options: ["The lām", "The alif after the fatḥah", "The final vowel"],
        answer: "The alif after the fatḥah",
        explanation:
          "The first syllable has a fatḥah followed by alif, forming the long ‘ā’.",
      },
    ],
  },
  {
    id: "recall",
    topic: "Hafazan",
    title: "Recall one ayah at a time",
    icon: BookOpen,
    color: "blue",
    example: "إِنَّ مَعَ الْعُسْرِ يُسْرًا",
    exampleLabel: "Ash-Sharh 94:6",
    introduction:
      "Choose one ayah and read it carefully. Cover the text, recite it from memory, then uncover it and compare your recitation with the text.",
    exercise:
      "Try the sequence with the ayah shown here. If you miss a word, read that phrase again and repeat the full ayah from memory.",
    reference: {
      label: "Read and listen to Ash-Sharh 94:6",
      url: "https://quran.com/94/6",
    },
    questions: [
      {
        prompt: "What comes immediately after you read the ayah?",
        options: [
          "Cover the text and recite",
          "Move on to the next surah",
          "Skip to the next lesson",
        ],
        answer: "Cover the text and recite",
        explanation:
          "Covering the text gives you a chance to retrieve the ayah from memory.",
      },
      {
        prompt: "What should you do if you miss a word?",
        options: [
          "Finish the session",
          "Start a different ayah",
          "Review the phrase and try the full ayah again",
        ],
        answer: "Review the phrase and try the full ayah again",
        explanation:
          "Revisit the exact phrase, then practise recalling it in the full ayah.",
      },
    ],
  },
  {
    id: "phrasing",
    topic: "Tarannum",
    title: "Practise a recitation phrase",
    icon: Ear,
    color: "violet",
    example: "قُلْ هُوَ اللَّهُ أَحَدٌ",
    exampleLabel: "Al-Ikhlas 112:1",
    introduction:
      "Start with a short ayah and listen to a reciter. Listen for how their voice rises and falls, as well as where they pause.",
    exercise:
      "Use the listening example below. Recite the ayah at a comfortable pitch and check that each word remains clear as your voice moves.",
    reference: {
      label: "Listen to Al-Ikhlas 112:1",
      url: "https://quran.com/112/1",
    },
    questions: [
      {
        prompt: "What should you listen for in the model recitation?",
        options: [
          "Only how loud it is",
          "The pitch movement and the pauses",
          "Only the overall speed",
        ],
        answer: "The pitch movement and the pauses",
        explanation:
          "Listening for pitch movement and pauses helps you hear how the phrase is shaped.",
      },
      {
        prompt: "What should remain clear while you vary your pitch?",
        options: ["Each word", "Only the last word", "Only the longest vowel"],
        answer: "Each word",
        explanation:
          "Practise the phrase at a pitch that lets you pronounce every word clearly.",
      },
    ],
  },
];

const reviewIntervals = [1, 3, 7, 14, 30];
const millisecondsPerDay = 86_400_000;
const progressKey = "quran-companion-learning-v1";

type Progress = Record<string, { dueAt: number; interval: number }>;
type Session = { lessons: Lesson[]; review: boolean };

function readProgress(): Progress {
  try {
    const saved = JSON.parse(read(progressKey) ?? "{}") as Progress | null;
    const progress: Progress = {};

    for (const lesson of lessons) {
      const entry = saved?.[lesson.id];
      if (
        entry &&
        Number.isFinite(entry.dueAt) &&
        Number.isInteger(entry.interval) &&
        entry.interval >= 0 &&
        entry.interval < reviewIntervals.length
      ) {
        progress[lesson.id] = entry;
      }
    }

    return progress;
  } catch {
    return {};
  }
}

export function getLearnSummary() {
  const progress = Object.values(readProgress());
  const now = Date.now();
  return {
    completedLessons: progress.length,
    totalLessons: lessons.length,
    dueLessons: progress.filter(({ dueAt }) => dueAt <= now).length,
  };
}

import { useJournal } from "../goals/useJournal";
import { mark } from "../goals/model";
export function LearnView() {
  const { update, journal, goals } = useJournal();
  const [progress, setProgress] = useState<Progress>({});
  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const returningRef = useRef(false);

  useEffect(() => {
    function syncProgress() {
      setProgress(readProgress());
      setNow(Date.now());
    }

    syncProgress();
    window.addEventListener("focus", syncProgress);
    window.addEventListener("storage", syncProgress);
    window.addEventListener("profile-change", syncProgress);
    return () => {
      window.removeEventListener("focus", syncProgress);
      window.removeEventListener("storage", syncProgress);
      window.removeEventListener("profile-change", syncProgress);
    };
  }, []);

  useEffect(() => {
    if (!session && returningRef.current) {
      titleRef.current?.focus();
      returningRef.current = false;
    }
  }, [session]);

  const completed = lessons.filter((lesson) => progress[lesson.id]);
  const due = completed.filter((lesson) => progress[lesson.id].dueAt <= now);
  const nextDue = Math.min(
    ...completed.map((lesson) => progress[lesson.id].dueAt),
  );
  const featured = lessons.find((lesson) => !progress[lesson.id]) ?? lessons[0];

  function finishSession(active: Session, missed: Set<string>) {
    const today = Date.now();
    const updated = { ...progress, ...readProgress() };
    for (const lesson of active.lessons) {
      const previous = updated[lesson.id];
      if (previous && !active.review) continue;

      const answeredCorrectly = !missed.has(lesson.id);
      if (previous && previous.dueAt > today && answeredCorrectly) continue;

      const interval =
        previous && answeredCorrectly
          ? Math.min(previous.interval + 1, reviewIntervals.length - 1)
          : 0;
      const nextReview = today + reviewIntervals[interval] * millisecondsPerDay;
      const dueAt =
        previous && previous.dueAt > today
          ? Math.min(previous.dueAt, nextReview)
          : nextReview;
      updated[lesson.id] = { interval, dueAt };
    }

    setProgress(updated);
    setNow(today);
    try {
      write(progressKey, JSON.stringify(updated));
      update((j) =>
        mark(
          j,
          "lessons",
          active.lessons.map((l) => l.id),
        ),
      );
      return true;
    } catch {
      return false;
    }
  }

  function closeSession() {
    returningRef.current = true;
    setSession(null);
  }

  if (session) {
    return (
      <LessonPlayer
        session={session}
        onClose={closeSession}
        onFinish={(missed) => finishSession(session, missed)}
      />
    );
  }

  return (
    <div className={`page learn-page ${styles.layout}`}>
      <div className="page-heading">
        <h1 ref={titleRef} tabIndex={-1}>
          Learn to recite
        </h1>
        <Vocabulary />
        <p>
          {journal.lessons.length}
          {goals.lessons > 0 && " / " + goals.lessons} lessons or reviews today
          · <a href="/#quran">Edit goals</a>
        </p>
        <p>
          Study a short lesson, check your understanding, and return when a
          review is due.
        </p>
      </div>

      <section
        className="featured-lesson"
        aria-labelledby="featured-lesson-title"
      >
        <div>
          <span className="card-kicker">{featured.topic}</span>
          <h2 id="featured-lesson-title">{featured.title}</h2>
          <p>{featured.introduction}</p>
          <button
            className="primary-button"
            type="button"
            onClick={() => setSession({ lessons: [featured], review: false })}
          >
            {progress[featured.id] ? "Revisit lesson" : "Begin lesson"}{" "}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
        <div className={`lesson-visual ${styles.featuredExample}`}>
          <span lang="ar" dir="rtl">
            {featured.example}
          </span>
          <small>{featured.exampleLabel}</small>
        </div>
      </section>

      <section className="section-block" aria-labelledby="pathway-heading">
        <div className="section-title">
          <h2 id="pathway-heading">Your lessons</h2>
          <span className="soft-pill">
            {completed.length} of {lessons.length} complete
          </span>
        </div>
        <div className="tier-list">
          {lessons.map((lesson) => {
            const Icon = lesson.icon;
            const locked = lesson.id === "phrasing" && !progress.madd;
            return (
              <button
                key={lesson.id}
                type="button"
                className="tier-card"
                disabled={locked}
                onClick={() => setSession({ lessons: [lesson], review: false })}
              >
                <span className={`tier-number ${lesson.color}`}>
                  {locked ? (
                    <LockKeyhole size={20} aria-hidden="true" />
                  ) : (
                    <Icon size={20} aria-hidden="true" />
                  )}
                </span>
                <span className="tier-main">
                  <strong>{lesson.topic}</strong>
                  <small>{lesson.title}</small>
                  {locked && (
                    <small>Complete the Tajwid lesson to unlock.</small>
                  )}
                  {progress[lesson.id] && (
                    <small className={styles.completed}>
                      <Check size={14} aria-hidden="true" /> Completed
                    </small>
                  )}
                </span>
                {!locked && (
                  <span className="tier-meta">
                    <ArrowRight size={18} aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="review-card" aria-labelledby="review-heading">
        <span className="review-icon" aria-hidden="true">
          <RotateCcw size={23} />
        </span>
        <div>
          <h2 id="review-heading">Spaced review</h2>
          <p>
            {due.length
              ? `${due.length} ${due.length === 1 ? "lesson is" : "lessons are"} ready for review.`
              : completed.length
                ? `Next review ${new Date(nextDue).toLocaleDateString(undefined, { month: "short", day: "numeric" })}.`
                : "Finish your first lesson to start a review schedule."}
          </p>
        </div>
        {completed.length > 0 && (
          <button
            className="secondary-button"
            type="button"
            onClick={() =>
              setSession({
                lessons: due.length ? due : completed,
                review: true,
              })
            }
          >
            {due.length ? "Review now" : "Review early"}{" "}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
      </section>
    </div>
  );
}

function LessonPlayer({
  session,
  onClose,
  onFinish,
}: {
  session: Session;
  onClose: () => void;
  onFinish: (missed: Set<string>) => boolean;
}) {
  const [phase, setPhase] = useState<"study" | "questions" | "done">(
    session.review ? "questions" : "study",
  );
  const [exampleHidden, setExampleHidden] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const firstLesson = session.lessons[0];
  const quiz = session.lessons.flatMap((lesson) =>
    lesson.questions.map((question) => ({ question, lesson })),
  );
  const { question, lesson } = quiz[questionIndex];
  const correct = selected === question.answer;

  useEffect(() => {
    heading.current?.focus();
  }, [phase, questionIndex]);

  useEffect(() => {
    if (correct) continueButton.current?.focus();
  }, [correct]);

  function choose(option: string) {
    if (correct) return;
    setSelected(option);
    if (option !== question.answer)
      setMissed((previous) => new Set(previous).add(lesson.id));
  }

  function advance() {
    if (questionIndex + 1 === quiz.length) {
      setSaved(onFinish(missed));
      setPhase("done");
      return;
    }
    setSelected(null);
    setQuestionIndex((current) => current + 1);
  }

  return (
    <div className={`page learn-page ${styles.layout}`}>
      <button className="secondary-button" type="button" onClick={onClose}>
        <ArrowLeft size={18} aria-hidden="true" /> All lessons
      </button>

      {phase === "study" && (
        <section className={styles.player}>
          <p className="eyebrow">{firstLesson.topic}</p>
          <h1 ref={heading} tabIndex={-1}>
            {firstLesson.title}
          </h1>
          <p>{firstLesson.introduction}</p>
          <div
            className={styles.example}
            data-hidden={exampleHidden || undefined}
          >
            <span lang="ar" dir="rtl">
              {firstLesson.example}
            </span>
            <span>{firstLesson.exampleLabel}</span>
          </div>
          {firstLesson.id === "recall" && (
            <button
              className="secondary-button"
              type="button"
              onClick={() => setExampleHidden(!exampleHidden)}
            >
              {exampleHidden ? "Reveal ayah" : "Cover ayah"}
            </button>
          )}
          <h2>Try it</h2>
          <p>{firstLesson.exercise}</p>
          {firstLesson.reference && (
            <p>
              <a
                className={styles.reference}
                href={firstLesson.reference.url}
                target="_blank"
                rel="noreferrer"
              >
                {firstLesson.reference.label} (opens in a new tab)
              </a>
            </p>
          )}
          <button
            className="primary-button"
            type="button"
            onClick={() => setPhase("questions")}
          >
            Check my understanding <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      )}

      {phase === "questions" && (
        <section className={styles.player}>
          <p className="eyebrow">
            {session.review ? "Review" : lesson.topic} · Question{" "}
            {questionIndex + 1} of {quiz.length}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {question.prompt}
          </h1>
          <div
            className={styles.answers}
            role="group"
            aria-label="Answer choices"
          >
            {question.options.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={selected === option}
                aria-disabled={correct || undefined}
                data-correct={(correct && selected === option) || undefined}
                className={styles.answer}
                onClick={() => choose(option)}
              >
                {option}
                {correct && selected === option && (
                  <Check size={19} aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
          <p className={styles.feedback} role="status">
            {selected &&
              (correct
                ? `Correct. ${question.explanation}`
                : "Try another answer.")}
          </p>
          {correct && (
            <button
              ref={continueButton}
              className="primary-button"
              type="button"
              onClick={advance}
            >
              {questionIndex + 1 === quiz.length ? "Finish" : "Next question"}{" "}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
        </section>
      )}

      {phase === "done" && (
        <section className={styles.player}>
          <span className="review-icon" aria-hidden="true">
            <Check size={23} />
          </span>
          <h1 ref={heading} tabIndex={-1}>
            {session.review ? "Review complete" : "Lesson complete"}
          </h1>
          <p>
            {saved
              ? "Your progress and next review date are saved."
              : "Your browser couldn’t save progress on this device. The result is available while this page stays open."}
          </p>
          <button className="primary-button" type="button" onClick={onClose}>
            Return to lessons <ArrowRight size={18} aria-hidden="true" />
          </button>
          <p>
            <Link
              href={
                firstLesson.id === "recall"
                  ? "/hafazan?chapter=94&verse=6"
                  : firstLesson.id === "phrasing"
                    ? "/studio?chapter=112&verse=1"
                    : "/studio"
              }
            >
              {firstLesson.id === "recall"
                ? "Practise Ash-Sharh 94:6"
                : firstLesson.id === "phrasing"
                  ? "Practise Al-Ikhlas 112:1"
                  : "Try it in Studio"}{" "}
              →
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
