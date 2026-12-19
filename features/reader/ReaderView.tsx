"use client";
import { Jump } from "./navigation/Jump";
import { adjacent, juzOf } from "./navigation/passage";
import { pageOf } from "../mushaf/pages";
import { claimAudioFocus } from "../voice/audioFocus";
import { Vocabulary } from "./vocabulary/Vocabulary";
import ranges from "../family-circle/ranges.json";
import Link from "next/link";
import { useVoice, useRecording } from "../audio/hooks";
import { voices } from "../audio/tracks";
import { useSaved } from "../useSaved";
import { useJournal } from "../goals/useJournal";
import { mark } from "../goals/model";
import { read, write } from "@/features/account/storage";

import {
  Headphones,
  Brain,
  Check,
  ChevronLeft,
  Play,
  Pause,
  Layers,
  Maximize,
  Minimize,
  PanelLeft,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronRight,
  MapPin,
  Mic,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useRibbons, ribbons, type Ribbon } from "./useRibbons";
import { useAwake } from "./useAwake";
import { StudyStatus, StudyLine, StudyTools, WordLesson } from "./study/Study";
import { useStudy, type Preferences } from "./study/useStudy";
import { LiveAyahLine } from "../voice/LiveAyahLine";
import { VoiceBar } from "../voice/VoiceBar";
import { useLiveRecitation } from "../voice/useLiveRecitation";

export type ReadingPosition = { chapter: number; verse: number };

type ReaderProps = {
  juz?: number;
  autoVoice?: boolean;
  familyStatus?: string;
  selection: ReadingPosition;
  onPositionChange: (selection: ReadingPosition) => boolean;
  notify: (message: string) => void;
};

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
  autoVoice = false,
  familyStatus,
  selection,
  onPositionChange,
  notify,
}: ReaderProps) {
  const range = juz ? ranges[juz - 1] : undefined;
  const inside = (p: ReadingPosition) =>
    !range ||
    ((p.chapter > range.first.chapter ||
      (p.chapter === range.first.chapter && p.verse >= range.first.verse)) &&
      (p.chapter < range.last.chapter ||
        (p.chapter === range.last.chapter && p.verse <= range.last.verse)));
  const back = "/?familyJuz=" + juz + "#tadarus";
  const [view, setView] = useSaved<Preferences>("readingView", {
    focus: false,
    english: true,
    edition: "ms.basmeih",
  });
  const study = useStudy(
    selection.chapter,
    view.flow ? { ...view, english: false } : view,
  );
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
    claimAudioFocus("reciter");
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
  const { marks: bookmarks, change, error: bookmarkError } = useRibbons();
  const [quiet, focus] = useState(false);
  const [hidden, hide] = useState(false);
  const header = useRef<HTMLDivElement>(null);
  const [barHeight, measure] = useState(64);
  useEffect(() => {
    const node = header.current;
    if (!node) return;
    const observer = new ResizeObserver(() => measure(node.offsetHeight + 12));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const [settings, options] = useState(false);
  const prefs = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!settings) return;
    const panel = prefs.current!;
    const narrow = matchMedia("(max-width:1049px)");
    function modal() {
      panel.close();
      if (narrow.matches) panel.showModal();
      else panel.show();
    }
    modal();
    narrow.addEventListener("change", modal);
    return () => {
      narrow.removeEventListener("change", modal);
      panel.close();
    };
  }, [settings]);
  const [rail, showRail] = useState(true);
  const awakeFailed = useAwake(!!view.awake);
  const flow = !!view.flow && !view.focus;
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog:modal")) {
        if (settings) options(false);
        else if (hidden) hide(false);
        else focus(false);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [settings, hidden]);
  const [fontSize, setFontSize] = useState(36);
  const [chapterError, setChapterError] = useState<number | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [chapterRetry, setChapterRetry] = useState(0);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [picker, setPicker] = useState<
    "search" | "bookmarks" | "ayah" | "modes" | null
  >(null);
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
  const [liveOpen, setLiveOpen] = useState(autoVoice);
  const activeVerseWords = useMemo(
    () => currentChapter?.verses[selection.verse - 1]?.words ?? [],
    [currentChapter, selection.verse],
  );
  const live = useLiveRecitation({
    words: activeVerseWords,
    ayahKey: selection.chapter + ":" + selection.verse,
    onComplete: ({ matched, total }) => {
      const id = selection.chapter + ":" + selection.verse;
      update((j) => mark(j, "read", [id], false));
      notify(`Ayah ${id} · ${matched}/${total} words matched.`);
      const nextVerse = currentChapter?.verses[selection.verse];
      if (nextVerse) {
        const nextPos = { chapter: selection.chapter, verse: nextVerse.number };
        if (inside(nextPos)) {
          onPositionChange(nextPos);
          setPendingScroll(nextPos);
          return nextPos.chapter + ":" + nextPos.verse;
        }
      }
    },
  });
  const liveActive = liveOpen;

  useEffect(() => {
    function syncSize() {
      try {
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
    syncSize();
    window.addEventListener("profile-change", syncSize);
    return () => window.removeEventListener("profile-change", syncSize);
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
      if (header.current && header.current.offsetHeight + 12 !== barHeight) {
        measure(header.current.offsetHeight + 12);
        return;
      }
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
    barHeight,
    pendingScroll,
    study.translation.pending,
    study.words.pending,
  ]);

  useEffect(() => {
    if (!picker) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    if (picker === "search" && matchMedia("(min-width: 900px)").matches)
      searchRef.current?.focus();
  }, [picker]);

  function openPicker(view: "search" | "bookmarks" | "ayah" | "modes") {
    hide(false);
    live.stop();
    options(false);
    if (dialogRef.current) dialogRef.current.scrollTop = 0;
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
    const saved = bookmarks.find((bookmark) =>
      samePosition(bookmark, position),
    );
    change(position, saved ? undefined : "Reading");
    notify(
      saved
        ? "Bookmark removed."
        : "Saved to bookmarks · " + position.chapter + ":" + position.verse,
    );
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

  function actions(position: ReadingPosition, next?: ReadingPosition | null) {
    const id = position.chapter + ":" + position.verse;
    const done = journal.read.includes(id);
    return (
      <div className={styles.actions} dir="ltr">
        <button onClick={() => listen(position.chapter, position.verse)}>
          {playing === id ? "Pause" : "Listen"}
        </button>
        <Link
          prefetch={false}
          href={
            "/hafazan?chapter=" + position.chapter + "&verse=" + position.verse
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
    );
  }
  const before = adjacent(selection, -1, catalog, juz);
  const after = adjacent(selection, 1, catalog, juz);
  const selectedId = selection.chapter + ":" + selection.verse;
  const currentPage = pageOf(selection.chapter, selection.verse);
  const currentJuz = juzOf(selection);
  const modes = ["Study", "Verse by verse", "Continuous"];
  const modeIndex = flow ? 2 : view.focus ? 1 : 0;
  const concealed = quiet && hidden && !liveOpen && !settings && !picker;
  function toggleVoice() {
    hide(false);
    if (liveOpen) live.stop();
    else jumpTo(selection);
    setLiveOpen(!liveOpen);
  }
  function immersive() {
    options(false);
    hide(false);
    focus(!quiet);
    // Preserve the visible passage if the reader scrolled beyond their pin.
    let anchor = selection;
    if (!view.focus && !liveActive && currentChapter) {
      const selected = document
        .getElementById(ayahId(selection.chapter, selection.verse))
        ?.getBoundingClientRect();
      if (
        selected &&
        (selected.bottom < barHeight || selected.top > window.innerHeight - 85)
      ) {
        const column = header.current?.parentElement
          ?.querySelector("section[aria-labelledby=reader-surah-heading]")
          ?.getBoundingClientRect();
        if (column) {
          const x = column.left + column.width / 2;
          for (const y of [0.35, 0.5, 0.65]) {
            const verse = Number(
              document
                .elementFromPoint(x, window.innerHeight * y)
                ?.closest("article")
                ?.getAttribute("data-verse"),
            );
            if (verse) {
              anchor = { chapter: selection.chapter, verse };
              onPositionChange(anchor);
              break;
            }
          }
        }
      }
    }
    setPendingScroll(anchor);
    if (!quiet) notify("Tap the text to hide or show controls.");
  }
  const activeBookmark = bookmarks.some((m) => samePosition(m, selection));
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
    <div
      className={`page reader-page ${styles.reader}`}
      data-theme={view.theme ?? "paper"}
      data-quiet={quiet}
      data-hidden={concealed}
      onClick={(event) => {
        if (
          !quiet ||
          liveActive ||
          settings ||
          picker ||
          header.current?.contains(event.target as Node) ||
          !(event.target instanceof Element) ||
          event.target.closest(
            "button,a,input,select,label,summary,dialog,[role=group],[role=region]",
          ) ||
          window.getSelection()?.toString()
        )
          return;
        const verse = Number(
          event.target.closest("article")?.getAttribute("data-verse"),
        );
        if (verse && verse !== selection.verse)
          onPositionChange({ chapter: selection.chapter, verse });
        hide(!hidden);
      }}
      style={{ "--reader-top": barHeight + "px" } as React.CSSProperties}
      onKeyDown={(event) => {
        if (
          !quiet ||
          settings ||
          picker ||
          lesson ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLSelectElement
        )
          return;
        const target =
          event.key === "ArrowLeft"
            ? before
            : event.key === "ArrowRight"
              ? after
              : null;
        if (target) {
          event.preventDefault();
          jumpTo(target);
        }
      }}
      data-rail={rail && !quiet}
      data-panel={settings}
    >
      <h1 className={styles.sr}>{range ? "Juz " + juz : "Read the Quran"}</h1>
      {range && !quiet && (
        <p role="status">
          {familyStatus} · <Link href={back}>View board</Link> ·{" "}
          <Link href="/read">Full reader</Link>
        </p>
      )}
      <div ref={header} className={styles.sticky}>
        <div className={styles.toolbar}>
          <button
            className={"icon-button " + styles.sideToggle}
            aria-label="Surah sidebar"
            aria-pressed={rail}
            onClick={() => showRail(!rail)}
          >
            <PanelLeft size={19} />
          </button>
          <button
            aria-label={
              "Find surah or ayah · " +
              (summary?.name ?? selection.chapter) +
              " " +
              selectedId
            }
            title="Find a surah, ayah, page or juz"
            className={`selector-button ${styles.surahControl}`}
            type="button"
            aria-haspopup="dialog"
            onClick={() => openPicker("search")}
          >
            <span>
              <strong>{summary?.name ?? `Surah ${selection.chapter}`}</strong>
              <small>
                Juz {currentJuz} · p. {currentPage}
                <span className={styles.wide}> · Ayah {selection.verse}</span>
              </small>
            </span>
            <ChevronDown size={18} aria-hidden="true" />
          </button>
          <div className={styles.tools}>
            <button
              className="icon-button"
              aria-label="Search surahs and ayat"
              title="Search"
              aria-haspopup="dialog"
              onClick={() => openPicker("search")}
            >
              <Search size={19} />
            </button>
            <button
              className={"icon-button " + styles.wide}
              aria-label="Open bookmarks"
              title="Bookmarks"
              aria-haspopup="dialog"
              onClick={() => openPicker("bookmarks")}
            >
              <Bookmark size={19} />
            </button>
            <button
              className={styles.modePicker}
              aria-haspopup="dialog"
              aria-label={"Reading modes · " + modes[modeIndex]}
              title="Reading modes and tools"
              onClick={() => openPicker("modes")}
            >
              <Layers size={19} />
              <span className={styles.wide}>{modes[modeIndex]}</span>
            </button>
            {!quiet && (
              <button
                className="icon-button"
                aria-pressed={liveActive}
                title="Live recitation"
                aria-label={liveActive ? "Close voice" : "Live recite"}
                onClick={toggleVoice}
              >
                <Mic size={19} />
              </button>
            )}
            <button
              className="icon-button"
              aria-label="Reading preferences"
              title="Reading preferences"
              aria-expanded={settings}
              onClick={() => options(!settings)}
            >
              Aa
            </button>
            <button
              className="icon-button"
              title={quiet ? "Exit focus" : "Focus reading"}
              aria-label={quiet ? "Exit focus" : "Focus reading"}
              onClick={immersive}
            >
              {quiet ? <Minimize size={19} /> : <Maximize size={19} />}
            </button>
          </div>
        </div>
        {liveActive && (
          <VoiceBar
            label={`${summary?.name ?? "Surah " + selection.chapter} ${selection.chapter}:${selection.verse}`}
            status={live.status}
            mode={live.mode}
            cloudAvailable={live.cloudAvailable}
            onModeChange={live.setMode}
            state={live.state}
            notice={live.notice}
            onStart={live.start}
            onStop={live.stop}
            onReset={live.reset}
            onRetry={live.retry}
            onSkip={live.skipCurrent}
          />
        )}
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

      <div className={styles.workspace}>
        {rail && !quiet && (
          <aside className={styles.rail} aria-label="Surah list">
            <strong>Surahs</strong>
            {catalog
              .filter(
                (item) =>
                  !range ||
                  (item.id >= range.first.chapter &&
                    item.id <= range.last.chapter),
              )
              .map((item) => (
                <button
                  key={item.id}
                  aria-current={
                    item.id === selection.chapter ? "true" : undefined
                  }
                  onClick={() =>
                    jumpTo(
                      range && item.id === range.first.chapter
                        ? range.first
                        : { chapter: item.id, verse: 1 },
                    )
                  }
                >
                  <small>{item.id}</small>
                  {item.name}
                </button>
              ))}
          </aside>
        )}
        {settings && (
          <dialog
            ref={prefs}
            onCancel={() => options(false)}
            className={styles.panel}
            aria-label="Reading preferences"
          >
            <div className={styles.panelHead}>
              <strong>Reading preferences</strong>
              <button
                className="icon-button"
                aria-label="Close preferences"
                onClick={() => options(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className={styles.actions + " " + styles.options}>
              <span>Arabic · {fontSize}px</span>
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

            <label>
              Arabic type
              <select
                value={view.script ?? "quran"}
                onChange={(e) =>
                  setView({
                    ...view,
                    script: e.target.value === "system" ? "system" : "quran",
                  })
                }
              >
                <option value="quran">Amiri Quran</option>
                <option value="system">System serif</option>
              </select>
            </label>
            <label>
              Line spacing
              <select
                value={view.spacing ?? 2.1}
                onChange={(e) =>
                  setView({ ...view, spacing: Number(e.target.value) })
                }
              >
                <option value="1.9">Compact</option>
                <option value="2.1">Regular</option>
                <option value="2.5">Spacious</option>
              </select>
            </label>
            <label>
              Theme
              <select
                value={view.theme ?? "paper"}
                onChange={(e) =>
                  setView({
                    ...view,
                    theme: e.target.value as Preferences["theme"],
                  })
                }
              >
                {["paper", "white", "night", "black"].map((v, i) => (
                  <option key={v} value={v}>
                    {["Cream", "White", "Night", "Black"][i]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reciter{" "}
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
            </label>
            <label>
              Translation size · {view.translationSize ?? 17}px
              <input
                type="range"
                min={14}
                max={28}
                value={view.translationSize ?? 17}
                onChange={(e) =>
                  setView({ ...view, translationSize: Number(e.target.value) })
                }
              />
            </label>
            <Vocabulary />
            <StudyTools
              view={flow ? { ...view, english: false } : view}
              save={(v) =>
                setView(
                  flow && !v.english
                    ? { ...v, english: view.english }
                    : { ...v, flow: false },
                )
              }
              study={study}
            />
            {flow && (
              <small>
                Continuous mode shows Arabic only. Switch to Study to see
                translations.
              </small>
            )}
            <label>
              <input
                type="checkbox"
                checked={!!view.awake}
                onChange={(e) => setView({ ...view, awake: e.target.checked })}
              />{" "}
              Keep screen awake
            </label>
            <button className={styles.apply} onClick={() => options(false)}>
              Done
            </button>
          </dialog>
        )}
        <div className={styles.column}>
          {awakeFailed && (
            <p role="status">This browser couldn’t keep the screen awake.</p>
          )}
          {bookmarkError && (
            <p role="alert">Bookmarks may only last for this visit.</p>
          )}
          <StudyStatus study={study} />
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
                  <p>
                    <Link href="/#quran">
                      {journal.read.length}
                      {goals.read > 0 ? " / " + goals.read : ""} read today
                    </Link>
                  </p>
                </div>
                <span className={styles.surahArabic} lang="ar" dir="rtl">
                  {currentChapter.arabic}
                </span>
              </header>

              <div
                className={flow ? styles.flow : styles.verses}
                dir={flow ? "rtl" : undefined}
              >
                {currentChapter.verses
                  .filter(
                    (v) =>
                      inside({ chapter: currentChapter.id, verse: v.number }) &&
                      (!view.focus || v.number === selection.verse),
                  )
                  .map((verse) => {
                    const words = study.words.data?.[verse.number - 1];

                    const next =
                      verse.number < currentChapter.verseCount
                        ? {
                            chapter: currentChapter.id,
                            verse: verse.number + 1,
                          }
                        : currentChapter.id < 114
                          ? { chapter: currentChapter.id + 1, verse: 1 }
                          : null;
                    const previous =
                      verse.number > 1
                        ? {
                            chapter: currentChapter.id,
                            verse: verse.number - 1,
                          }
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
                    const saved = bookmarks.find((bookmark) =>
                      samePosition(bookmark, position),
                    );
                    const isPosition = samePosition(selection, position);
                    return (
                      <article
                        key={verse.number}
                        data-verse={verse.number}
                        id={ayahId(position.chapter, position.verse)}
                        className={`${styles.verse} ${isPosition ? styles.current : ""}`}
                        aria-label={`Ayah ${verse.number}`}
                        tabIndex={-1}
                      >
                        {!flow && (
                          <div className={styles.ayahTools} dir="ltr">
                            {quiet ? (
                              <button
                                className={styles.number}
                                aria-label={"Select ayah " + verse.number}
                                aria-pressed={isPosition}
                                onClick={() => {
                                  onPositionChange(position);
                                  openPicker("ayah");
                                }}
                              >
                                {verse.number}
                              </button>
                            ) : (
                              <span className={styles.verseNumber}>
                                {verse.number}
                              </span>
                            )}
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
                                aria-label={`Live recite from ayah ${verse.number}`}
                                title="Live voice tracking from this ayah"
                                onClick={() => {
                                  live.stop();
                                  setLiveOpen(true);
                                  jumpTo(position);
                                }}
                              >
                                <Mic size={19} aria-hidden="true" />
                              </button>
                              <button
                                className="icon-button"
                                type="button"
                                aria-label={
                                  saved
                                    ? `Remove bookmark from ayah ${verse.number}`
                                    : `Bookmark ayah ${verse.number}`
                                }
                                title={
                                  saved ? "Remove bookmark" : "Bookmark ayah"
                                }
                                style={
                                  saved
                                    ? {
                                        color:
                                          ribbons[saved.ribbon ?? "Reading"],
                                      }
                                    : undefined
                                }
                                aria-pressed={!!saved}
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
                        )}{" "}
                        <div className={styles.ayahText}>
                          <p
                            className={styles.arabic}
                            lang="ar"
                            dir="rtl"
                            style={{
                              fontSize,
                              lineHeight: view.spacing ?? 2.1,
                              fontFamily:
                                view.script === "system" ? "serif" : undefined,
                            }}
                          >
                            {isPosition &&
                            liveActive &&
                            live.state.words.length > 0 &&
                            (live.status === "listening" ||
                              live.status === "starting" ||
                              live.state.matched > 0 ||
                              live.state.mistakes > 0) ? (
                              <LiveAyahLine words={live.state.words} />
                            ) : words ? (
                              <StudyLine
                                words={words}
                                interactive={!!view.words}
                                inline={!!view.inline && !!view.words}
                                tajwid={!!view.tajwid}
                                chapter={position.chapter}
                                verse={position.verse}
                                open={openWord}
                              />
                            ) : (
                              verse.arabic
                            )}
                            {flow && (
                              <button
                                title="Set reading position and open ayah actions"
                                aria-haspopup="dialog"
                                className={styles.number}
                                aria-label={"Select ayah " + verse.number}
                                aria-pressed={isPosition}
                                onClick={() => {
                                  onPositionChange(position);
                                  openPicker("ayah");
                                }}
                              >
                                {verse.number.toLocaleString("ar-EG")}
                              </button>
                            )}
                          </p>
                          {!flow &&
                            view.english &&
                            translated(verse.number) && (
                              <p
                                className={styles.translation}
                                style={{ fontSize: view.translationSize ?? 17 }}
                                lang={
                                  study.edition === "ms.basmeih" ? "ms" : "en"
                                }
                              >
                                {translated(verse.number)}
                              </p>
                            )}
                        </div>
                        {!flow && actions(position, next)}
                        {view.focus && !quiet && (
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
              {!view.focus &&
                currentChapter.id < (range?.last.chapter ?? 114) && (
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
                {!flow &&
                  view.english &&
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
                This surah could not be loaded. Check your connection and try
                again.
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
        </div>
      </div>
      {quiet && currentChapter && (
        <div
          className={styles.dock}
          role="group"
          aria-label="Focus reading tools"
        >
          <button
            disabled={!before}
            aria-label="Previous ayah"
            onClick={() => before && jumpTo(before)}
          >
            <ChevronLeft size={21} />
            Prev
          </button>
          <button
            aria-label="Bookmark current ayah"
            aria-pressed={activeBookmark}
            onClick={() => toggleBookmark(selection)}
          >
            {activeBookmark ? (
              <BookmarkCheck size={19} />
            ) : (
              <Bookmark size={19} />
            )}
            {activeBookmark ? "Saved" : "Save"}
          </button>
          <button
            aria-label={
              playing === selectedId
                ? "Pause current ayah"
                : "Listen to current ayah"
            }
            onClick={() => listen(selection.chapter, selection.verse)}
          >
            {playing === selectedId ? <Pause size={19} /> : <Play size={19} />}
            {playing === selectedId ? "Pause" : "Listen"}
          </button>
          <button aria-pressed={liveActive} onClick={toggleVoice}>
            <Mic size={19} />
            {liveActive ? "Close" : "Recite"}
          </button>
          <button
            aria-label={"Ayah actions " + selectedId}
            onClick={() => openPicker("ayah")}
          >
            <BookOpen size={19} />
            {selectedId}
          </button>
          <button
            disabled={!after}
            aria-label="Next ayah"
            onClick={() => after && jumpTo(after)}
          >
            <ChevronRight size={21} />
            Next
          </button>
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
            {picker === "modes"
              ? "Reading modes"
              : picker === "ayah"
                ? "Ayah " + selection.chapter + ":" + selection.verse
                : picker === "bookmarks"
                  ? "Bookmarks"
                  : "Find a passage"}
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

        {picker === "modes" ? (
          <div className={styles.choices}>
            {modes.map((mode, i) => (
              <button
                key={mode}
                aria-pressed={modeIndex === i}
                onClick={() => {
                  setView({ ...view, focus: i === 1, flow: i === 2 });
                  jumpTo(selection);
                }}
              >
                <span>
                  {mode}
                  <small>
                    {
                      [
                        "Ayah cards with optional translation and word tools",
                        "One ayah at a time with previous and next controls",
                        "Flowing Arabic text with numbered ayat",
                      ][i]
                    }
                  </small>
                </span>
                {modeIndex === i && <Check size={20} />}
              </button>
            ))}
            {!range && (
              <Link href={"/mushaf?at=" + selectedId}>
                <span>
                  Quran pages
                  <small>Full-page Mushaf · Page {currentPage}</small>
                </span>
                <BookOpen size={20} />
              </Link>
            )}
            <hr />
            <button onClick={() => openPicker("bookmarks")}>
              Bookmarks
              <Bookmark size={19} />
            </button>
            <Link href={juz ? "/audio?juz=" + juz : "/audio"}>
              Audio library
              <Headphones size={19} />
            </Link>
            <Link
              href={
                "/hafazan?chapter=" +
                selection.chapter +
                "&verse=" +
                selection.verse
              }
            >
              Hafazan
              <Brain size={19} />
            </Link>
          </div>
        ) : picker === "ayah" ? (
          <div className={styles.dialogContent}>
            <p>Current reading position</p>
            {actions(selection)}
            <div className={styles.actions}>
              <button
                aria-pressed={activeBookmark}
                onClick={() => toggleBookmark(selection)}
              >
                {activeBookmark ? "Remove bookmark" : "Bookmark ayah"}
              </button>
              <button
                onClick={() => {
                  focus(false);
                  hide(false);
                  setView({ ...view, flow: false, focus: true });
                  jumpTo(selection);
                }}
              >
                Study this ayah
              </button>
            </div>
          </div>
        ) : picker === "bookmarks" ? (
          <div className={styles.dialogContent}>
            {bookmarks.length ? (
              <ul className={styles.results}>
                {bookmarks.map((bookmark) => {
                  const item = catalog.find(
                    (entry) => entry.id === bookmark.chapter,
                  );
                  return (
                    <li key={`${bookmark.chapter}:${bookmark.verse}`}>
                      <div className={styles.tag}>
                        <select
                          aria-label={
                            "Bookmark category " +
                            bookmark.chapter +
                            ":" +
                            bookmark.verse
                          }
                          style={{
                            borderLeft:
                              "5px solid " +
                              ribbons[bookmark.ribbon ?? "Reading"],
                          }}
                          value={bookmark.ribbon ?? "Reading"}
                          onChange={(e) =>
                            change(bookmark, e.target.value as Ribbon)
                          }
                        >
                          {Object.keys(ribbons).map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          aria-label={
                            "Remove bookmark " +
                            bookmark.chapter +
                            ":" +
                            bookmark.verse
                          }
                          onClick={() => change(bookmark)}
                        >
                          Remove
                        </button>
                      </div>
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
            <Jump
              position={selection}
              verseCount={summary?.verseCount ?? 0}
              juz={juz}
              onGo={jumpTo}
            />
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
