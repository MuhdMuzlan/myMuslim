"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  PanelLeft,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { useSaved } from "../useSaved";
import type { Preferences } from "../reader/study/useStudy";
import { useAwake } from "../reader/useAwake";
import { useRibbons } from "../reader/useRibbons";
import ranges from "../family-circle/ranges.json";
import { usePosition } from "../reader/usePosition";
import { count, pageOf, startOf } from "./pages";
import styles from "./Mushaf.module.css";

const juzPages = ranges.map(({ first }) => pageOf(first.chapter, first.verse));

const themes = [
  ["paper", "Cream"],
  ["white", "White"],
  ["night", "Night"],
  ["black", "Black"],
] as const;

function CornerRosette({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 28 28"
      width="26"
      height="26"
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r="12"
        fill="var(--mushaf-medallion-bg)"
        stroke="var(--mushaf-gold)"
        strokeWidth="1.25"
      />
      <rect
        x="8.2"
        y="8.2"
        width="11.6"
        height="11.6"
        fill="none"
        stroke="var(--mushaf-gold)"
        strokeWidth="1.1"
      />
      <rect
        x="8.2"
        y="8.2"
        width="11.6"
        height="11.6"
        transform="rotate(45 14 14)"
        fill="none"
        stroke="var(--mushaf-gold)"
        strokeWidth="1.1"
      />
      <circle cx="14" cy="14" r="2.4" fill="var(--mushaf-gold)" />
    </svg>
  );
}

function FinialMark({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 16"
      width="64"
      height="16"
      aria-hidden="true"
    >
      <path
        d="M4 8 H22 M42 8 H60"
        stroke="var(--mushaf-gold)"
        strokeWidth="1"
        strokeOpacity="0.7"
      />
      <polygon
        points="32,2 40,8 32,14 24,8"
        fill="var(--mushaf-medallion-bg)"
        stroke="var(--mushaf-gold)"
        strokeWidth="1.1"
      />
      <circle cx="32" cy="8" r="2" fill="var(--mushaf-gold)" />
      <circle cx="20" cy="8" r="1.4" fill="var(--mushaf-gold)" />
      <circle cx="44" cy="8" r="1.4" fill="var(--mushaf-gold)" />
    </svg>
  );
}

export function Mushaf() {
  const params = useSearchParams();
  const { position, save } = usePosition();
  const [chapter, verse] = (params.get("at") || "").split(":").map(Number);
  const target =
    Number.isInteger(verse) &&
    verse > 0 &&
    chapterCatalog[chapter - 1]?.verseCount >= verse
      ? { chapter, verse }
      : position;
  if (!target)
    return (
      <p role="status" className="page">
        Opening Mushaf…
      </p>
    );
  return <Book initial={target} save={save} />;
}

type Position = { chapter: number; verse: number };

function Book({
  initial,
  save,
}: {
  initial: Position;
  save: (p: Position) => boolean;
}) {
  const [current, setCurrent] = useState(initial);
  const navigated = useRef(false);
  const page = pageOf(current.chapter, current.verse);
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [quiet, setQuiet] = useState(false);
  const [rail, showRail] = useState(true);
  const [appearance, setAppearance] = useState(false);
  const [view, changeView] = useSaved<Preferences>("readingView", {
    focus: false,
    english: true,
    edition: "ms.basmeih",
  });
  const zoom = !!view.zoom;
  function setZoom(nextZoom: boolean) {
    changeView({ ...view, zoom: nextZoom });
  }
  const { marks, change, error } = useRibbons();
  const saved = marks.find((m) => pageOf(m.chapter, m.verse) === page);
  const awakeFailed = useAwake(!!view.awake);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const q = matchMedia("(min-width:900px)");
    const resize = () => setWide(q.matches);
    resize();
    q.addEventListener("change", resize);
    return () => q.removeEventListener("change", resize);
  }, []);
  const spread = wide && !zoom && !!view.spread;
  const step = spread ? 2 : 1;
  const [secondFailed, setSecondFailed] = useState(0);
  const [unsaved, setUnsaved] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const surah = chapterCatalog[current.chapter - 1];
  const juz =
    ranges.findIndex(
      ({ last }) =>
        current.chapter < last.chapter ||
        (current.chapter === last.chapter && current.verse <= last.verse),
    ) + 1;
  const ref = current.chapter + ":" + current.verse;

  function go(next: number, target?: Position) {
    dialog.current?.close();
    if (!Number.isInteger(next) || next < 1 || next > count) return;
    const pin = target ?? startOf(next);
    navigated.current = true;
    setFailed(false);
    setSecondFailed(0);
    setCurrent(pin);
    if (next !== page) setLoaded(0);
    else if (loaded === page) setUnsaved(!save(pin));
    scroller.current?.scrollTo(0, 0);
    if (location.search) history.replaceState(null, "", "/mushaf");
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        dialog.current?.open ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.key === "Escape") {
        setQuiet(false);
        setAppearance(false);
        setZoom(false);
      }
      if (
        e.key === "ArrowLeft" &&
        !(spread && page === count - 1 && secondFailed !== count)
      )
        go(Math.min(count, page + step));
      if (e.key === "ArrowRight") go(Math.max(1, page - step));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const activeTheme = view.theme ?? "paper";

  return (
    <div
      className={`page reader-page ${styles.mushaf}`}
      data-quiet={quiet}
      data-rail={rail && !quiet}
      data-theme={activeTheme}
      aria-label="Full-page Mushaf"
    >
      <h1 className={styles.sr}>Mushaf · {surah.name}</h1>

      <div className={styles.sticky}>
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
            className={`selector-button ${styles.surahControl}`}
            type="button"
            onClick={() => dialog.current?.showModal()}
            aria-haspopup="dialog"
            aria-label={`Go to page, surah or juz · ${surah.name} page ${page}`}
            title="Find a surah, page or juz"
          >
            <span>
              <strong>{surah.name}</strong>
              <small>
                Juz {juz} · p. {page}
                <span className={styles.wide}> · Ayah {current.verse}</span>
              </small>
            </span>
            <ChevronDown size={18} aria-hidden="true" />
          </button>
          <div className={styles.tools}>
            <button
              className="icon-button"
              aria-label="Go to page, surah or juz"
              title="Jump to page, surah or juz"
              aria-haspopup="dialog"
              onClick={() => dialog.current?.showModal()}
            >
              <Search size={19} />
            </button>
            <button
              className="icon-button"
              aria-label={saved ? "Remove page bookmark" : "Bookmark page"}
              title={saved ? "Remove bookmark" : "Bookmark page"}
              aria-pressed={!!saved}
              onClick={() =>
                change(saved ?? current, saved ? undefined : "Reading")
              }
            >
              <Bookmark size={19} fill={saved ? "currentColor" : "none"} />
            </button>
            {wide && (
              <button
                className={styles.modePicker}
                disabled={zoom}
                aria-pressed={spread}
                aria-label="Two-page spread"
                title={
                  spread ? "Switch to single page" : "Switch to two-page spread"
                }
                onClick={() => changeView({ ...view, spread: !spread })}
              >
                <BookOpen size={18} />
                <span className={styles.wide}>
                  {spread ? "Spread" : "Mushaf"}
                </span>
              </button>
            )}
            <button
              className="icon-button"
              aria-label={zoom ? "Fit page" : "Enlarge page"}
              title={zoom ? "Fit page" : "Enlarge page"}
              aria-pressed={zoom}
              onClick={() => setZoom(!zoom)}
            >
              {zoom ? <ZoomOut size={19} /> : <ZoomIn size={19} />}
            </button>
            <button
              className="icon-button"
              aria-label="Mushaf appearance"
              title="Mushaf theme and options"
              aria-expanded={appearance}
              onClick={() => setAppearance(!appearance)}
            >
              Aa
            </button>
            <button
              className="icon-button"
              aria-label={quiet ? "Exit focus reading" : "Focus reading"}
              title={quiet ? "Exit focus" : "Focus reading"}
              onClick={() => {
                setAppearance(false);
                setQuiet(!quiet);
              }}
            >
              {quiet ? <Minimize size={19} /> : <Maximize size={19} />}
            </button>
          </div>
        </div>

        {appearance && !quiet && (
          <div
            className={styles.appearanceBar}
            role="region"
            aria-label="Mushaf appearance"
          >
            <div className={styles.themePills} role="group" aria-label="Paper theme">
              {themes.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={activeTheme === id}
                  onClick={() =>
                    changeView({
                      ...view,
                      theme: id as Preferences["theme"],
                    })
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <label className={styles.awakeToggle}>
              <input
                type="checkbox"
                checked={!!view.awake}
                onChange={(e) =>
                  changeView({ ...view, awake: e.target.checked })
                }
              />
              Keep screen awake
            </label>
            <Link
              className={styles.readerSwitch}
              href={"/read?bookmark=" + ref}
            >
              Open in text reader
            </Link>
          </div>
        )}
      </div>

      <div className={styles.workspace}>
        {rail && !quiet && (
          <aside className={styles.rail} aria-label="Surah list">
            <strong>Surahs</strong>
            {chapterCatalog.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={item.id === current.chapter ? "true" : undefined}
                onClick={() =>
                  go(pageOf(item.id, 1), { chapter: item.id, verse: 1 })
                }
              >
                <small>{item.id}</small>
                <span>{item.name}</span>
              </button>
            ))}
          </aside>
        )}

        <section
          className={styles.column}
          aria-labelledby="mushaf-surah-heading"
        >
          {!quiet && (
            <header className={styles.surahHeading}>
              <div className={styles.surahIntro}>
                <p className="eyebrow">
                  Surah {surah.id} · {surah.verseCount} ayat
                </p>
                <h2 id="mushaf-surah-heading">{surah.name}</h2>
                <p className={styles.surahMeta}>
                  Page {page}
                  {spread && page < count ? "–" + (page + 1) : ""} of {count} ·
                  Juz {juz} ·{" "}
                  <Link href={"/read?bookmark=" + ref}>Read with translation</Link>
                </p>
              </div>
              <span className={styles.surahArabic} lang="ar" dir="rtl">
                {surah.arabic}
              </span>
            </header>
          )}

          <div className={styles.mushafCard}>
            <div
              className={styles.frameOuter}
              data-spread={spread && page < count}
              data-zoom={zoom}
            >
              <CornerRosette className={`${styles.corner} ${styles.cornerTL}`} />
              <CornerRosette className={`${styles.corner} ${styles.cornerTR}`} />
              <CornerRosette className={`${styles.corner} ${styles.cornerBL}`} />
              <CornerRosette className={`${styles.corner} ${styles.cornerBR}`} />
              <FinialMark className={`${styles.finial} ${styles.finialTop}`} />
              <FinialMark className={`${styles.finial} ${styles.finialBottom}`} />

              <div className={styles.frameInner}>
                <div
                  className={styles.stage}
                  data-spread={spread && page < count}
                  data-zoom={zoom}
                  ref={scroller}
                  dir={zoom && !failed ? "rtl" : "ltr"}
                  onClick={() => {
                    if (quiet) setQuiet(false);
                  }}
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    touch.current =
                      e.touches.length === 1
                        ? { x: t.clientX, y: t.clientY }
                        : null;
                  }}
                  onTouchCancel={() => {
                    touch.current = null;
                  }}
                  onTouchEnd={(e) => {
                    const start = touch.current;
                    touch.current = null;
                    if (
                      !start ||
                      zoom ||
                      (window.visualViewport?.scale ?? 1) > 1
                    )
                      return;
                    const dx = e.changedTouches[0].clientX - start.x;
                    const dy = e.changedTouches[0].clientY - start.y;
                    if (Math.abs(dx) > Math.max(55, Math.abs(dy) * 2))
                      go(
                        Math.max(
                          1,
                          Math.min(count, page + step * Math.sign(dx)),
                        ),
                      );
                  }}
                >
                  {failed ? (
                    <div role="alert" className={styles.error}>
                      <p>Page {page} couldn’t load. Check your connection.</p>
                      <div className={styles.errorActions}>
                        <button
                          type="button"
                          onClick={() => {
                            setRetry(retry + 1);
                            setFailed(false);
                          }}
                        >
                          Retry
                        </button>
                        <Link href={"/read?bookmark=" + ref}>Read as text</Link>
                      </div>
                    </div>
                  ) : (
                    <>
                      {loaded !== page && (
                        <span className={styles.loading} role="status">
                          Opening page {page}…
                        </span>
                      )}
                      {spread &&
                        page < count &&
                        (secondFailed === page + 1 ? (
                          <button
                            type="button"
                            className={styles.retrySecond}
                            onClick={() => setSecondFailed(0)}
                          >
                            Retry page {page + 1}
                          </button>
                        ) : (
                          <img
                            key={"left" + page}
                            className={`${styles.sheet} ${styles.leftSheet}`}
                            draggable={false}
                            alt={"Arabic Mushaf page " + (page + 1)}
                            src={
                              "https://apiquran.mp3quran.net/api/quran_pages_svg/" +
                              String(page + 1).padStart(3, "0") +
                              ".svg"
                            }
                            onError={() => setSecondFailed(page + 1)}
                          />
                        ))}
                      <img
                        key={page + "-" + retry}
                        draggable={false}
                        className={zoom ? styles.zoom : styles.sheet}
                        style={{ opacity: loaded === page ? 1 : 0 }}
                        src={
                          "https://apiquran.mp3quran.net/api/quran_pages_svg/" +
                          String(page).padStart(3, "0") +
                          ".svg"
                        }
                        alt={
                          "Arabic Mushaf page " +
                          page +
                          ", beginning at " +
                          startOf(page).chapter +
                          ":" +
                          startOf(page).verse +
                          ". Use Reader for accessible text."
                        }
                        onLoad={() => {
                          setLoaded(page);
                          if (navigated.current) setUnsaved(!save(current));
                        }}
                        onError={() => setFailed(true)}
                      />
                    </>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <small role="alert" className={styles.notice}>
                Bookmark storage unavailable
              </small>
            )}
            {awakeFailed && (
              <small className={styles.notice}>Keep awake unavailable</small>
            )}
            {unsaved && (
              <small role="status" className={styles.notice}>
                This position could not be saved.
              </small>
            )}

            {!quiet && (
              <progress
                className={styles.progress}
                aria-label="Mushaf page progress"
                value={page}
                max={count}
              />
            )}

            <footer className={styles.pager}>
              <button
                type="button"
                disabled={
                  page === count ||
                  (spread && page === count - 1 && secondFailed !== count)
                }
                aria-label="Next page"
                onClick={() => go(Math.min(count, page + step))}
              >
                <ChevronLeft size={18} />
                <span>Next</span>
              </button>
              <button
                type="button"
                className={styles.pagePill}
                onClick={() => dialog.current?.showModal()}
                aria-haspopup="dialog"
              >
                <span aria-live="polite">
                  Page {page}
                  {spread && page < count ? "–" + (page + 1) : ""} / {count}
                </span>
              </button>
              <button
                type="button"
                disabled={page === 1}
                aria-label="Previous page"
                onClick={() => go(Math.max(1, page - step))}
              >
                <span>Previous</span>
                <ChevronRight size={18} />
              </button>
            </footer>

            {!quiet && (
              <p className={styles.hint}>
                Swipe or press ← / → to turn pages · Madani Mushaf
              </p>
            )}
          </div>
        </section>
      </div>

      <dialog
        ref={dialog}
        className={styles.picker}
        aria-labelledby="jump-title"
      >
        <div className={styles.dialogBar}>
          <h2 id="jump-title">Go to</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        <small>
          Page {page} of {count} · Juz {juz}
        </small>
        {marks.length > 0 && (
          <label>
            Bookmarks
            <select
              value=""
              onChange={(e) => {
                const m = marks[Number(e.target.value)];
                go(pageOf(m.chapter, m.verse), m);
              }}
            >
              <option value="" disabled>
                Choose bookmark
              </option>
              {marks.map((m, i) => (
                <option key={i} value={i}>
                  {m.ribbon ?? "Reading"} · {m.chapter}:{m.verse} · Page{" "}
                  {pageOf(m.chapter, m.verse)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Theme
          <select
            value={activeTheme}
            onChange={(e) =>
              changeView({
                ...view,
                theme: e.target.value as Preferences["theme"],
              })
            }
          >
            {themes.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <form
          key={page}
          onSubmit={(e) => {
            e.preventDefault();
            go(Number(new FormData(e.currentTarget).get("page")));
          }}
        >
          <label>
            Page (1–604)
            <input
              required
              name="page"
              type="number"
              inputMode="numeric"
              min={1}
              max={count}
              defaultValue={page}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button>Go</button>
        </form>
        <label>
          Surah
          <select
            value=""
            onChange={(e) => {
              const chapter = Number(e.target.value);
              go(pageOf(chapter, 1), { chapter, verse: 1 });
            }}
          >
            <option disabled value="">
              Choose surah
            </option>
            {chapterCatalog.map((s) => (
              <option value={s.id} key={s.id}>
                {s.id}. {s.name} · {s.arabic}
              </option>
            ))}
          </select>
        </label>
        <label>
          Juz
          <select
            value=""
            onChange={(e) => {
              const index = Number(e.target.value);
              go(juzPages[index], ranges[index].first);
            }}
          >
            <option disabled value="">
              Choose juz
            </option>
            {juzPages.map((p, i) => (
              <option key={i} value={i}>
                Juz {i + 1} · Page {p}
              </option>
            ))}
          </select>
        </label>
        <p>
          Swipe right or press ← for the next page. Turning a page updates your
          reading position.
        </p>
        <div className={styles.dialogLinks}>
          <Link href={"/read?bookmark=" + ref}>Open in text reader</Link>
          <Link href="/">myMuslim home</Link>
        </div>
        <small>Pages by MP3Quran · Index by Al Quran Cloud</small>
      </dialog>
    </div>
  );
}
