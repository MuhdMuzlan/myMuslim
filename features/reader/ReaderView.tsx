"use client";
import ranges from "../family-circle/ranges.json";
import Link from "next/link";
import { useVoice, useRecording } from "../audio/hooks";
import { voices } from "../audio/tracks";
import { useSaved } from "../useSaved";
import { useJournal } from "../goals/useJournal";
import { mark } from "../goals/model";
import { read, write } from "@/features/account/storage";

import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronRight,
  Headphones,
  MapPin,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  defaultChapter,
  defaultChapterSummary,
  listChapters,
  loadArabic,
  loadRecitation,
  type Recitation,
  translationName,
  type Chapter,
  type ChapterSummary,
} from "@/lib/quran";
import styles from "./ReaderView.module.css";
import { StudyLine, StudyTools, WordLesson } from "./study/Study";
import { useStudy, type Preferences } from "./study/useStudy";

export type ReadingPosition = { chapter: number; verse: number };

type ReaderProps = {
  juz?: number;
  familyStatus?: string;
  selection: ReadingPosition;
  onPositionChange: (selection: ReadingPosition) => boolean;
  onKaraoke: (selection: ReadingPosition) => void;
  notify: (message: string) => void;
};

const BOOKMARKS_KEY = "quran-companion:bookmarks";
const FONT_SIZE_KEY = "quran-companion:arabic-size";
const MIN_SIZE = 26;
const MAX_SIZE = 52;

function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, "")
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) =>
      String(digit.charCodeAt(0) % 16),
    )
    .replace(/[\s'’._-]/g, "");
}

function samePosition(left: ReadingPosition, right: ReadingPosition) {
  return left.chapter === right.chapter && left.verse === right.verse;
}

function ayahId(chapter: number, verse: number) {
  return `mushaf-${chapter}-${verse}`;
}

export function ReaderView({
  juz,
  familyStatus,
  selection,
  onPositionChange,
  onKaraoke,
  notify,
}: ReaderProps) {
  const range = juz ? ranges[juz - 1] : undefined;
  const inside = (p: ReadingPosition) =>
    !range ||
    ((p.chapter > range.first.chapter ||
      (p.chapter === range.first.chapter && p.verse >= range.first.verse)) &&
      (p.chapter < range.last.chapter ||
        (p.chapter === range.last.chapter && p.verse <= range.last.verse)));
  const back = "/?familyJuz=" + juz + "#community";
  const [view, setView] = useSaved<Preferences>("readingView", {
    focus: false,
    english: true,
    edition: "ms.basmeih",
  });
  const study = useStudy(selection.chapter, view);
  const [lesson, setLesson] = useState<{
    chapter: number;
    verse: number;
    index: number;
  }>();
  const translated = (n: number) => study.translation.data?.[n - 1] ?? "";
  const { journal, update, goals } = useJournal();
  const [playing, setPlaying] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const [voice, changeVoice] = useVoice();
  const recording = useRecording(selection.chapter, voice);
  const [local, setLocal] = useState<{ url: string; data: Recitation }>();
  const stopAt = useRef<number | null>(null);
  useEffect(() => {
    const url = recording?.url;
    if (!url) return;
    const abort = new AbortController();
    loadRecitation(selection.chapter, abort.signal, voice)
      .then((data) => {
        if (!abort.signal.aborted) setLocal({ url, data });
      })
      .catch(() => {});
    return () => abort.abort();
  }, [recording, selection.chapter, voice]);
  const openWord = useCallback(
    (chapter: number, verse: number, index: number) => {
      audio.current?.pause();
      setPlaying("");
      setLesson({ chapter, verse, index });
    },
    [],
  );
  function listen(chapter: number, verse: number) {
    const player = audio.current;
    if (!player) return;
    const id = chapter + ":" + verse;
    if (id === playing) {
      player.pause();
      setPlaying("");
      return;
    }
    const timing =
      local && local.url === recording?.url
        ? local.data.timings.find((t) => t.verse === verse)
        : undefined;
    const src =
      timing && local
        ? local.url
        : "https://everyayah.com/data/" +
          voices[voice].ayah +
          "/" +
          String(chapter).padStart(3, "0") +
          String(verse).padStart(3, "0") +
          ".mp3";
    if (player.src !== src) player.src = src;
    stopAt.current = timing?.end ?? null;
    if (timing) player.currentTime = timing.start;
    setPlaying(id);
    player.play().catch((error) => {
      if (error.name !== "AbortError" && player.src === src) {
        setPlaying("");
        player.removeAttribute("src");
        notify("Audio unavailable. Check your connection and try again.");
      }
    });
  }
  const [chapter, setChapter] = useState<Chapter | null>(
    selection.chapter === defaultChapter.id ? defaultChapter : null,
  );
  const [catalog, setCatalog] = useState<ChapterSummary[]>([
    defaultChapterSummary,
  ]);
  const [bookmarks, setBookmarks] = useState<ReadingPosition[]>([]);
  const [fontSize, setFontSize] = useState(36);
  const [chapterError, setChapterError] = useState<number | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [chapterRetry, setChapterRetry] = useState(0);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [picker, setPicker] = useState<"search" | "bookmarks" | null>(null);
  const [query, setQuery] = useState("");
  const [pendingScroll, setPendingScroll] = useState<ReadingPosition | null>(
    (range ? !samePosition(selection, range.first) : selection.verse > 1)
      ? selection
      : null,
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const focusAyahRef = useRef(false);
  const currentChapter = chapter?.id === selection.chapter ? chapter : null;
  const summary =
    currentChapter ?? catalog.find((item) => item.id === selection.chapter);

  useEffect(() => {
    function syncBookmarks() {
      try {
        const savedBookmarks: unknown = JSON.parse(read(BOOKMARKS_KEY) ?? "[]");
        if (Array.isArray(savedBookmarks)) {
          setBookmarks(
            savedBookmarks.filter(
              (item): item is ReadingPosition =>
                item &&
                Number.isInteger(item.chapter) &&
                item.chapter >= 1 &&
                item.chapter <= 114 &&
                Number.isInteger(item.verse) &&
                item.verse >= 1 &&
                item.verse <= 286,
            ),
          );
        }
        const savedSize = Number(read(FONT_SIZE_KEY));
        if (
          Number.isFinite(savedSize) &&
          savedSize >= MIN_SIZE &&
          savedSize <= MAX_SIZE
        )
          setFontSize(savedSize);
      } catch {
        // The reader can still be used when storage is unavailable.
      }
    }
    syncBookmarks();
    window.addEventListener("profile-change", syncBookmarks);
    return () => window.removeEventListener("profile-change", syncBookmarks);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogStatus("loading");
    listChapters(controller.signal)
      .then((chapters) => {
        if (controller.signal.aborted) return;
        setCatalog(chapters);
        setCatalogStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalogStatus("error");
      });
    return () => controller.abort();
  }, [catalogRetry]);

  useEffect(() => {
    const id = selection.chapter;
    if (id === defaultChapter.id) {
      setChapter(defaultChapter);
      return;
    }
    const controller = new AbortController();
    setChapterError(null);
    loadArabic(id, controller.signal)
      .then((nextChapter) => {
        if (!controller.signal.aborted) setChapter(nextChapter);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChapterError(id);
      });
    return () => controller.abort();
  }, [selection.chapter, chapterRetry]);

  useEffect(() => {
    if (
      !currentChapter ||
      pendingScroll?.chapter !== currentChapter.id ||
      study.translation.pending ||
      study.words.pending
    )
      return;
    const frame = requestAnimationFrame(() => {
      const ayah = document.getElementById(
        ayahId(pendingScroll.chapter, pendingScroll.verse),
      );
      if (focusAyahRef.current) ayah?.focus({ preventScroll: true });
      ayah?.scrollIntoView({ block: "start", behavior: "instant" });
      focusAyahRef.current = false;
      setPendingScroll(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [
    currentChapter,
    pendingScroll,
    study.translation.pending,
    study.words.pending,
  ]);

  useEffect(() => {
    if (!picker) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    if (picker === "search") searchRef.current?.focus();
  }, [picker]);

  function openPicker(view: "search" | "bookmarks") {
    setQuery("");
    setPicker(view);
  }

  function jumpTo(position: ReadingPosition) {
    if (range && !inside(position)) {
      dialogRef.current?.close();
      notify("Outside this juz. Open the full reader to change passages.");
      return;
    }
    audio.current?.pause();
    setPlaying("");
    dialogRef.current?.close();
    focusAyahRef.current = true;
    onPositionChange(position);
    setPendingScroll(position);
  }

  function toggleBookmark(position: ReadingPosition) {
    const saved = bookmarks.some((bookmark) =>
      samePosition(bookmark, position),
    );
    const next = saved
      ? bookmarks.filter((bookmark) => !samePosition(bookmark, position))
      : [...bookmarks, position];
    setBookmarks(next);
    try {
      write(BOOKMARKS_KEY, JSON.stringify(next));
      notify(
        saved
          ? "Bookmark removed."
          : `Ayah ${position.chapter}:${position.verse} bookmarked.`,
      );
    } catch {
      notify("Bookmark updated for this visit. Device storage is unavailable.");
    }
  }

  function resize(step: number) {
    const next = Math.max(MIN_SIZE, Math.min(MAX_SIZE, fontSize + step));
    setFontSize(next);
    try {
      write(FONT_SIZE_KEY, String(next));
    } catch {
      // The new size still applies for this visit.
    }
  }

  const search = normalizeSearch(query);
  const reference = search.match(/^(\d{1,3}):(\d{1,3})$/);
  const referredChapter =
    reference && catalog.find((item) => item.id === Number(reference[1]));
  const referredVerse = reference ? Number(reference[2]) : 0;
  const validReference =
    referredChapter &&
    referredVerse >= 1 &&
    referredVerse <= referredChapter.verseCount &&
    inside({ chapter: referredChapter.id, verse: referredVerse });
  const matchingChapters = catalog
    .filter(
      (c) =>
        !range || (c.id >= range.first.chapter && c.id <= range.last.chapter),
    )
    .filter((item) =>
      /^\d+$/.test(search)
        ? item.id === Number(search)
        : [item.name, item.meaning, item.arabic].some((field) =>
            normalizeSearch(field).includes(search),
          ),
    );
  const matchingVerses =
    search && !reference && currentChapter
      ? currentChapter.verses
          .filter((v) =>
            inside({ chapter: currentChapter.id, verse: v.number }),
          )
          .filter((verse) =>
            /^\d+$/.test(search)
              ? verse.number === Number(search)
              : normalizeSearch(translated(verse.number)).includes(search) ||
                normalizeSearch(verse.arabic).includes(search),
          )
          .slice(0, 12)
      : [];

  return (
    <div className={`page reader-page ${styles.reader}`}>
      <div className={"page-heading " + styles.title}>
        <h1>{range ? "Juz " + juz : "Read the Quran"}</h1>
        {!range && (
          <Link
            className={styles.book}
            href={`/mushaf?at=${selection.chapter}:${selection.verse}`}
          >
            <BookOpen size={18} /> Full-page Mushaf
          </Link>
        )}
        {range && (
          <p>
            <span role="status" style={{ overflowWrap: "anywhere" }}>
              {familyStatus}
            </span>{" "}
            · Only you see your pin · <Link href={back}>View board</Link> ·{" "}
            <Link href="/read">Full reader</Link>
          </p>
        )}
        <p>
          {journal.read.length}
          {goals.read > 0 && " / " + goals.read} ayat read today ·{" "}
          <Link href="/#quran">My goals</Link>
        </p>
      </div>

      <div className={styles.toolbar}>
        <button
          className={`selector-button ${styles.surahControl}`}
          type="button"
          aria-haspopup="dialog"
          onClick={() => openPicker("search")}
        >
          <span>
            <small>{range ? "Surahs in juz " + juz : "Choose surah"}</small>
            <strong>{summary?.name ?? `Surah ${selection.chapter}`}</strong>
          </span>
          <ChevronDown size={18} aria-hidden="true" />
        </button>
        <div className={styles.tools}>
          <button
            className="icon-button"
            type="button"
            aria-label="Search surahs and ayat"
            aria-haspopup="dialog"
            onClick={() => openPicker("search")}
          >
            <Search size={20} aria-hidden="true" />
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label="Open bookmarks"
            aria-haspopup="dialog"
            onClick={() => openPicker("bookmarks")}
          >
            <Bookmark size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      <audio
        ref={audio}
        onTimeUpdate={(e) => {
          if (
            stopAt.current !== null &&
            e.currentTarget.currentTime >= stopAt.current
          )
            e.currentTarget.pause();
        }}
        onError={(e) => {
          if (e.currentTarget.hasAttribute("src")) {
            setPlaying("");
            notify("Audio unavailable. Check your connection and try again.");
            e.currentTarget.removeAttribute("src");
          }
        }}
        onEnded={() => setPlaying("")}
        onPause={(e) => {
          if (e.currentTarget.paused) setPlaying("");
        }}
      />
      <div className={styles.actions + " " + styles.options}>
        <button
          aria-pressed={view.focus}
          onClick={() => {
            setView({ ...view, focus: !view.focus });
            jumpTo(selection);
          }}
        >
          One ayah
        </button>
        <select
          aria-label="Reciter"
          className={styles.reciter}
          value={voice}
          onChange={(e) => {
            audio.current?.pause();
            setPlaying("");
            changeVoice(Number(e.target.value));
          }}
        >
          {voices.map((v, i) => (
            <option key={v.code} value={i}>
              {v.name}
            </option>
          ))}
        </select>
        <div
          className={styles.fontControls}
          role="group"
          aria-label="Arabic text size"
        >
          <button
            type="button"
            aria-label="Decrease Arabic text size"
            disabled={fontSize <= MIN_SIZE}
            onClick={() => resize(-2)}
          >
            A−
          </button>
          <button
            type="button"
            aria-label="Increase Arabic text size"
            disabled={fontSize >= MAX_SIZE}
            onClick={() => resize(2)}
          >
            A+
          </button>
        </div>
      </div>
      <StudyTools view={view} save={setView} study={study} />
      {lesson &&
        lesson.chapter === selection.chapter &&
        study.words.data?.[lesson.verse - 1] && (
          <WordLesson
            words={study.words.data[lesson.verse - 1]}
            index={lesson.index}
            reference={lesson.chapter + ":" + lesson.verse}
            translation={translated(lesson.verse)}
            language={study.edition === "ms.basmeih" ? "ms" : "en"}
            tajwid={!!view.tajwid}
            close={() => setLesson(undefined)}
            listen={() => listen(lesson.chapter, lesson.verse)}
          />
        )}
      {currentChapter ? (
        <section aria-labelledby="reader-surah-heading">
          <header className={styles.surahHeading}>
            <div>
              <p className="eyebrow">
                Surah {currentChapter.id} ·{" "}
                {range ? "Juz " + juz : currentChapter.verseCount + " ayat"}
              </p>
              <h2 id="reader-surah-heading">{currentChapter.name}</h2>
              <p>{currentChapter.meaning}</p>
            </div>
            <span className={styles.surahArabic} lang="ar" dir="rtl">
              {currentChapter.arabic}
            </span>
          </header>

          <div className={styles.verses}>
            {currentChapter.verses
              .filter(
                (v) =>
                  inside({ chapter: currentChapter.id, verse: v.number }) &&
                  (!view.focus || v.number === selection.verse),
              )
              .map((verse) => {
                const id = currentChapter.id + ":" + verse.number;
                const words = study.words.data?.[verse.number - 1];
                const done = journal.read.includes(id);
                const next =
                  verse.number < currentChapter.verseCount
                    ? { chapter: currentChapter.id, verse: verse.number + 1 }
                    : currentChapter.id < 114
                      ? { chapter: currentChapter.id + 1, verse: 1 }
                      : null;
                const previous =
                  verse.number > 1
                    ? { chapter: currentChapter.id, verse: verse.number - 1 }
                    : currentChapter.id > 1
                      ? {
                          chapter: currentChapter.id - 1,
                          verse: catalog[currentChapter.id - 2]?.verseCount,
                        }
                      : null;
                const position = {
                  chapter: currentChapter.id,
                  verse: verse.number,
                };
                const saved = bookmarks.some((bookmark) =>
                  samePosition(bookmark, position),
                );
                const isPosition = samePosition(selection, position);
                return (
                  <article
                    key={verse.number}
                    id={ayahId(position.chapter, position.verse)}
                    className={`${styles.verse} ${isPosition ? styles.current : ""}`}
                    aria-label={`Ayah ${verse.number}`}
                    tabIndex={-1}
                  >
                    <div className={styles.ayahTools}>
                      <span className={styles.verseNumber}>{verse.number}</span>
                      <div className={styles.ayahActions}>
                        <button
                          className={"icon-button " + styles.pin}
                          type="button"
                          aria-label={
                            isPosition
                              ? `Ayah ${verse.number} is your reading position`
                              : `Save reading position at ayah ${verse.number}`
                          }
                          title={
                            isPosition
                              ? "Current reading position"
                              : "Save reading position here"
                          }
                          aria-pressed={isPosition}
                          onClick={() => {
                            if (onPositionChange(position))
                              notify(
                                `Reading position set to ayah ${position.chapter}:${position.verse}.`,
                              );
                          }}
                        >
                          <MapPin size={16} aria-hidden="true" />
                          {isPosition ? "Here" : "Pin"}
                        </button>
                        <button
                          className="icon-button"
                          type="button"
                          aria-label={`Listen and follow at ayah ${verse.number}`}
                          title="Listen and follow"
                          onClick={() => onKaraoke(position)}
                        >
                          <Headphones size={19} aria-hidden="true" />
                        </button>
                        <button
                          className="icon-button"
                          type="button"
                          aria-label={
                            saved
                              ? `Remove bookmark from ayah ${verse.number}`
                              : `Bookmark ayah ${verse.number}`
                          }
                          title={saved ? "Remove bookmark" : "Bookmark ayah"}
                          aria-pressed={saved}
                          onClick={() => toggleBookmark(position)}
                        >
                          {saved ? (
                            <BookmarkCheck size={19} aria-hidden="true" />
                          ) : (
                            <Bookmark size={19} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className={styles.ayahText}>
                      <p
                        className={styles.arabic}
                        lang="ar"
                        dir="rtl"
                        style={{ fontSize }}
                      >
                        {words ? (
                          <StudyLine
                            words={words}
                            interactive={!!view.words}
                            tajwid={!!view.tajwid}
                            chapter={position.chapter}
                            verse={position.verse}
                            open={openWord}
                          />
                        ) : (
                          verse.arabic
                        )}
                      </p>
                      {view.english && translated(verse.number) && (
                        <p
                          className={styles.translation}
                          lang={study.edition === "ms.basmeih" ? "ms" : "en"}
                        >
                          {translated(verse.number)}
                        </p>
                      )}
                    </div>
                    <div className={styles.actions}>
                      <button
                        onClick={() => listen(position.chapter, position.verse)}
                      >
                        {playing === id ? "Pause" : "Listen"}
                      </button>
                      <Link
                        prefetch={false}
                        href={
                          "/studio?mode=hafazan&chapter=" +
                          position.chapter +
                          "&verse=" +
                          position.verse +
                          (juz ? "&juz=" + juz : "")
                        }
                      >
                        Hafazan
                      </Link>
                      <button
                        aria-pressed={done}
                        onClick={() => {
                          update((j) => mark(j, "read", [id], done));
                          if (!done)
                            onPositionChange(
                              view.focus ||
                                !next ||
                                !inside(next) ||
                                next.chapter !== position.chapter
                                ? position
                                : next,
                            );
                        }}
                      >
                        {done ? "✓ Read" : "Mark read"}
                      </button>
                    </div>
                    {view.focus && (
                      <div className={styles.actions}>
                        <button
                          disabled={!previous?.verse || !inside(previous)}
                          onClick={() => previous && jumpTo(previous)}
                        >
                          ← Previous
                        </button>
                        <button
                          disabled={!next || !inside(next)}
                          onClick={() => next && jumpTo(next)}
                        >
                          Next →
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
          {!view.focus && currentChapter.id < (range?.last.chapter ?? 114) && (
            <div className={styles.actions}>
              <button
                onClick={() =>
                  jumpTo({ chapter: currentChapter.id + 1, verse: 1 })
                }
              >
                Next surah →
              </button>
            </div>
          )}
          {range && (
            <div className={styles.actions}>
              <Link href={back}>
                {currentChapter.id === range.last.chapter &&
                (!view.focus || selection.verse === range.last.verse)
                  ? "End of juz · Return to family circle"
                  : "Back to family circle"}
              </Link>
            </div>
          )}
          <p className={styles.attribution}>
            {view.english &&
              (study.edition === "ms.basmeih"
                ? "Terjemahan oleh Abdullah Muhammad Basmeih. "
                : "English translation by " + translationName + ". ")}
            {(view.tajwid || view.words) &&
              "Tajwid and word data via Quran.com. "}
            Ayah audio by {voices[voice].name} via{" "}
            {recording?.url ? "MP3Quran" : "EveryAyah"}.
          </p>
        </section>
      ) : chapterError === selection.chapter ? (
        <div className={styles.empty}>
          <p role="alert">
            This surah could not be loaded. Check your connection and try again.
          </p>
          <div className={styles.retryActions}>
            <button
              className="secondary-button"
              type="button"
              onClick={() => setChapterRetry((attempt) => attempt + 1)}
            >
              Try again
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() =>
                onPositionChange(
                  range?.first ?? { chapter: defaultChapter.id, verse: 1 },
                )
              }
            >
              {range ? "Back to start of juz" : "Read Al-Fatihah"}
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.empty} role="status">
          Loading surah…
        </div>
      )}

      <dialog
        className={styles.dialog}
        ref={dialogRef}
        aria-labelledby="reader-dialog-heading"
        onClose={() => setPicker(null)}
      >
        <div className={styles.dialogHead}>
          <h2 id="reader-dialog-heading">
            {picker === "bookmarks" ? "Bookmarks" : "Find a surah or ayah"}
          </h2>
          <button
            className="icon-button"
            type="button"
            aria-label="Close dialog"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={21} aria-hidden="true" />
          </button>
        </div>

        {picker === "bookmarks" ? (
          <div className={styles.dialogContent}>
            {bookmarks.length ? (
              <ul className={styles.results}>
                {bookmarks.map((bookmark) => {
                  const item = catalog.find(
                    (entry) => entry.id === bookmark.chapter,
                  );
                  return (
                    <li key={`${bookmark.chapter}:${bookmark.verse}`}>
                      {!inside(bookmark) ? (
                        <Link
                          href={
                            "/read?bookmark=" +
                            bookmark.chapter +
                            ":" +
                            bookmark.verse
                          }
                        >
                          <strong>
                            {item?.name} · {bookmark.chapter}:{bookmark.verse}
                          </strong>{" "}
                          · Open in full reader ↗
                        </Link>
                      ) : (
                        <button type="button" onClick={() => jumpTo(bookmark)}>
                          <span>
                            <strong>
                              {item?.name ?? `Surah ${bookmark.chapter}`}
                            </strong>
                            <small>Ayah {bookmark.verse}</small>
                          </span>
                          <ArrowUpRight size={17} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={styles.dialogNotice}>
                Bookmark any ayah to find it here later.
              </p>
            )}
          </div>
        ) : (
          <div className={styles.dialogContent}>
            <form
              className={styles.searchForm}
              onSubmit={(event) => {
                event.preventDefault();
                if (validReference)
                  jumpTo({ chapter: referredChapter.id, verse: referredVerse });
              }}
            >
              <label htmlFor="reader-search">
                Surah name, number, or ayah reference
              </label>
              <div className={styles.searchField}>
                <Search size={19} aria-hidden="true" />
                <input
                  ref={searchRef}
                  id="reader-search"
                  type="search"
                  placeholder="e.g. Al-Fatihah or 2:255"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            </form>

            {catalogStatus === "loading" && (
              <p className={styles.dialogNotice} role="status">
                Loading surah list…
              </p>
            )}
            {catalogStatus === "error" && (
              <div className={styles.catalogStatus}>
                <p role="status">The full surah list is unavailable.</p>
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setCatalogRetry((attempt) => attempt + 1)}
                >
                  Retry
                </button>
              </div>
            )}
            {reference && (
              <ul className={styles.results}>
                {validReference ? (
                  <li>
                    <button
                      type="button"
                      onClick={() =>
                        jumpTo({
                          chapter: referredChapter.id,
                          verse: referredVerse,
                        })
                      }
                    >
                      <span>
                        <strong>{referredChapter.name}</strong>
                        <small>Ayah {referredVerse}</small>
                      </span>
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                ) : (
                  <li className={styles.dialogNotice}>
                    No available ayah matches that reference.
                  </li>
                )}
              </ul>
            )}
            {matchingVerses.length > 0 && currentChapter && (
              <>
                <h3 className={styles.resultsHeading}>
                  Ayat in {currentChapter.name}
                </h3>
                <ul className={styles.results}>
                  {matchingVerses.map((verse) => (
                    <li key={verse.number}>
                      <button
                        type="button"
                        onClick={() =>
                          jumpTo({
                            chapter: currentChapter.id,
                            verse: verse.number,
                          })
                        }
                      >
                        <span>
                          <strong>Ayah {verse.number}</strong>
                          <small>
                            {translated(verse.number) || verse.arabic}
                          </small>
                        </span>
                        <ChevronRight size={17} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {matchingChapters.length > 0 && (
              <>
                <h3 className={styles.resultsHeading}>Surahs</h3>
                <ul className={styles.results}>
                  {matchingChapters.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() =>
                          jumpTo(
                            range && item.id === range.first.chapter
                              ? range.first
                              : { chapter: item.id, verse: 1 },
                          )
                        }
                      >
                        <span className={styles.resultNumber}>{item.id}</span>
                        <span>
                          <strong>{item.name}</strong>
                          <small>
                            {item.meaning} · {item.verseCount} ayat
                          </small>
                        </span>
                        <span
                          className={styles.resultArabic}
                          lang="ar"
                          dir="rtl"
                        >
                          {item.arabic}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!reference &&
              !matchingChapters.length &&
              !matchingVerses.length &&
              catalogStatus !== "loading" && (
                <p className={styles.dialogNotice}>
                  No matches. Try a surah number or an ayah reference.
                </p>
              )}
          </div>
        )}
      </dialog>
    </div>
  );
}
