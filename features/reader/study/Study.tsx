import { Fragment, memo, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Volume2, X } from "lucide-react";
import { rules, type Word } from "./data";
import type { Preferences, useStudy } from "./useStudy";
import styles from "./Study.module.css";

const key = [
  ["mad", "Mad", "Panjangkan"],
  ["nasal", "Ghunnah", "Dengung"],
  ["hidden", "Ikhfa’", "Samarkan"],
  ["merge", "Idgham", "Masukkan"],
  ["change", "Iqlab", "Tukar bunyi"],
  ["echo", "Qalqalah", "Lantunkan"],
  ["silent", "Wasal / senyap", "Ketika sambung"],
];

export function StudyTools({
  view,
  save,
  study,
}: {
  view: Preferences;
  save: (v: Preferences) => void;
  study: ReturnType<typeof useStudy>;
}) {
  return (
    <div className={styles.tools}>
      <div className={styles.controls}>
        <select
          aria-label="Translation language"
          value={view.english ? study.edition : "off"}
          onChange={(e) =>
            save({
              ...view,
              english: e.target.value !== "off",
              edition:
                e.target.value === "off"
                  ? study.edition
                  : e.target.value === "ms.basmeih"
                    ? "ms.basmeih"
                    : "en.sahih",
            })
          }
        >
          <option value="ms.basmeih">Bahasa Melayu</option>
          <option value="en.sahih">English</option>
          <option value="off">Arabic only</option>
        </select>
        <button
          aria-pressed={!!view.tajwid}
          onClick={() => save({ ...view, tajwid: !view.tajwid })}
        >
          Tajwid
        </button>
        <button
          aria-pressed={!!view.words}
          onClick={() => save({ ...view, words: !view.words })}
        >
          Word by word
        </button>
      </div>
      {view.tajwid && (
        <details className={styles.key}>
          <summary>Tajwid colour guide</summary>
          <ul>
            {key.map(([tone, label, detail]) => (
              <li key={tone}>
                <strong className={styles[tone]}>● {label}</strong> · {detail}
              </li>
            ))}
          </ul>
          <p>
            Colours show recitation rules. Turn on Word by word and tap a word
            for its rule names.
          </p>
        </details>
      )}
      {view.words && (
        <p>
          Tap an Arabic word for pronunciation, transliteration and its English
          meaning.
        </p>
      )}
      {view.english && (
        <small>
          {study.edition === "ms.basmeih"
            ? "Terjemahan · Abdullah Muhammad Basmeih"
            : "Translation · Saheeh International"}
        </small>
      )}
      {(
        [
          ["Translation", study.translation],
          ["Word and tajwid data", study.words],
        ] as const
      ).map(([name, resource]) =>
        resource.pending ? (
          <p role="status" key={name}>
            Loading {name.toLowerCase()}…
          </p>
        ) : resource.failed ? (
          <p role="alert" key={name}>
            {name} unavailable.{" "}
            <button onClick={resource.retry}>Retry {name.toLowerCase()}</button>
          </p>
        ) : null,
      )}
    </div>
  );
}

function Arabic({ word, tajwid }: { word: Word; tajwid: boolean }) {
  if (!tajwid || !word.parts.length) return word.arabic;
  return word.parts.map(({ text, rule }, i) =>
    rule ? (
      <span key={i} className={styles[rules[rule][0]]} title={rules[rule][1]}>
        {text}
      </span>
    ) : (
      text
    ),
  );
}

export const StudyLine = memo(function StudyLine({
  words,
  chapter,
  verse,
  interactive,
  tajwid,
  open,
}: {
  words: Word[];
  interactive: boolean;
  tajwid: boolean;
  chapter: number;
  verse: number;
  open: (chapter: number, verse: number, index: number) => void;
}) {
  return words.map((word, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      {interactive ? (
        <button
          type="button"
          className={styles.word}
          aria-haspopup="dialog"
          onClick={() => open(chapter, verse, i)}
        >
          <Arabic word={word} tajwid={tajwid} />
        </button>
      ) : (
        <Arabic word={word} tajwid={tajwid} />
      )}
    </Fragment>
  ));
});

export function WordLesson({
  words,
  translation,
  language,
  reference,
  index,
  tajwid,
  close,
  listen,
}: {
  words: Word[];
  translation: string;
  language: "ms" | "en";
  reference: string;
  index: number;
  tajwid: boolean;
  close: () => void;
  listen: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [at, setAt] = useState(index);
  const [status, setStatus] = useState<"ready" | "playing" | "error">("ready");
  const word = words[at];
  const marked = [
    ...new Set(word.parts.map((p) => p.rule).filter((x) => x !== undefined)),
  ];
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  function move(next: number) {
    player.current?.pause();
    setStatus("ready");
    setAt(next);
  }
  function play() {
    const audio = player.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    audio.currentTime = 0;
    audio.play().catch((err) => {
      if (err.name !== "AbortError" && player.current === audio)
        setStatus("error");
    });
  }
  return (
    <dialog
      className={styles.lesson}
      ref={dialog}
      aria-label="Word by word"
      onClose={(e) => {
        if (!e.currentTarget.open) {
          player.current?.pause();
          close();
        }
      }}
    >
      <header>
        <strong>
          {reference} · Word {at + 1} of {words.length}
        </strong>
        <button
          aria-label="Close word lesson"
          onClick={() => dialog.current?.close()}
        >
          <X size={18} />
        </button>
      </header>
      <div aria-live="polite">
        <div className={styles.large} lang="ar" dir="rtl">
          <Arabic word={word} tajwid={tajwid} />
        </div>
        <div>{word.roman}</div>
        <h3>{word.meaning}</h3>
        {tajwid &&
          marked.map((rule) => (
            <div className={styles[rules[rule][0]]} key={rule}>
              {rules[rule][1]}
            </div>
          ))}
        {tajwid && !word.parts.length && (
          <small>Showing plain Arabic for this word.</small>
        )}
      </div>
      {word.audio && (
        <audio
          key={at}
          ref={player}
          preload="none"
          src={word.audio}
          onPlaying={() => setStatus("playing")}
          onPause={() => setStatus("ready")}
          onEnded={() => setStatus("ready")}
          onError={() => setStatus("error")}
        />
      )}
      {(!word.audio || status === "error") && (
        <p role="status">Word audio unavailable.</p>
      )}
      <footer>
        <button
          aria-label="Next word"
          onClick={() => move(at + 1)}
          disabled={at === words.length - 1}
        >
          <ChevronLeft />
        </button>
        {word.audio && status !== "error" ? (
          <button onClick={play}>
            <Volume2 size={18} />
            {status === "playing" ? "Pause" : "Listen"}
          </button>
        ) : (
          <button
            onClick={() => {
              dialog.current?.close();
              listen();
            }}
          >
            Listen to ayah
          </button>
        )}
        <button
          aria-label="Previous word"
          onClick={() => move(at - 1)}
          disabled={!at}
        >
          <ChevronRight />
        </button>
      </footer>
      {translation && (
        <details className={styles.context} lang={language}>
          <summary>
            {language === "ms"
              ? "Terjemahan ayat penuh"
              : "Full ayah translation"}
          </summary>
          <p>{translation}</p>
        </details>
      )}
      <small>English word meanings · Quran.com</small>
    </dialog>
  );
}
