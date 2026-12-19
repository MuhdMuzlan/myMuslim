import { SaveWord } from "../vocabulary/Vocabulary";
import { Fragment, memo, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Volume2, X } from "lucide-react";
import { rules, type Word } from "./data";
import type { Preferences, useStudy } from "./useStudy";
import styles from "./Study.module.css";

// Short listening cues. Quran.com supplies the annotations on each word.
const tips = {
  mad: "Panjangkan bunyi vokal yang ditanda. Dengar panjang bacaan dalam ayat penuh.",
  nasal: "Dengungkan bunyi melalui rongga hidung.",
  hidden:
    "Samarkan bunyi huruf yang ditanda dengan dengung sebelum huruf seterusnya.",
  merge:
    "Gabungkan bunyi huruf pertama ke dalam huruf selepasnya. Dengar kedua-duanya dalam bacaan bersambung.",
  change:
    "Tukarkan bunyi nun mati atau tanwin kepada bunyi mim dengan dengung sebelum ba.",
  echo: "Lantunkan bunyi huruf yang mati tanpa menambah bunyi vokal.",
  silent: "Perhatikan huruf yang tidak dibunyikan dalam bacaan bersambung.",
};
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
      {view.words && (
        <label className={styles.inlineSwitch}>
          <input
            type="checkbox"
            checked={!!view.inline}
            onChange={(e) => save({ ...view, inline: e.target.checked })}
          />{" "}
          Show meanings under words
        </label>
      )}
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
          <p>Tap a coloured word to explore the rule and listen.</p>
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
    </div>
  );
}
export function StudyStatus({ study }: { study: ReturnType<typeof useStudy> }) {
  return (
    <div className={styles.tools}>
      {" "}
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
  inline,
  interactive,
  tajwid,
  open,
}: {
  words: Word[];
  inline: boolean;
  interactive: boolean;
  tajwid: boolean;
  chapter: number;
  verse: number;
  open: (chapter: number, verse: number, index: number) => void;
}) {
  return words.map((word, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      {interactive || (tajwid && word.parts.some((p) => p.rule)) ? (
        <button
          type="button"
          className={styles.word}
          data-inline={inline}
          aria-haspopup="dialog"
          onClick={() => open(chapter, verse, i)}
        >
          <span lang="ar" dir="rtl">
            <Arabic word={word} tajwid={tajwid} />
          </span>
          {inline && (
            <small lang="en" dir="ltr">
              {word.meaning}
            </small>
          )}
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
  const [slow, slower] = useState(false);
  const [repeat, repeatWord] = useState(false);
  const remaining = useRef(0);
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
    audio.playbackRate = slow ? 0.75 : 1;
    remaining.current = repeat ? 2 : 0;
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
            <details className={styles.tip} key={rule}>
              <summary className={styles[rules[rule][0]]}>
                {rules[rule][1]} · Learn
              </summary>
              <p lang="ms">{tips[rules[rule][0]]}</p>
              <a
                target="_blank"
                rel="noreferrer"
                href="https://tajweed.me/category/tajweed/basic-tajweed-rules/"
              >
                Tajwid reference ↗
              </a>
            </details>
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
          onEnded={(e) => {
            if (remaining.current > 0) {
              remaining.current--;
              e.currentTarget.currentTime = 0;
              void e.currentTarget.play().catch(() => setStatus("error"));
            } else setStatus("ready");
          }}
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
      {word.audio && (
        <div className={styles.speeds}>
          <button
            aria-pressed={slow}
            onClick={() => {
              slower(!slow);
              if (player.current) player.current.playbackRate = slow ? 1 : 0.75;
            }}
          >
            Slow · 0.75×
          </button>
          <button
            aria-pressed={repeat}
            onClick={() => {
              repeatWord(!repeat);
              remaining.current = repeat ? 0 : 2;
            }}
          >
            Repeat 3×
          </button>
        </div>
      )}
      <SaveWord
        id={reference + ":" + (at + 1)}
        arabic={word.arabic}
        roman={word.roman}
        meaning={word.meaning}
      />
      {tajwid && word.audio && status !== "error" && (
        <button
          onClick={() => {
            dialog.current?.close();
            listen();
          }}
        >
          Listen in full ayah
        </button>
      )}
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
