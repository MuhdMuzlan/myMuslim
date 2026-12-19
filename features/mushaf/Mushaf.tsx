"use client";

import { Bookmark, BookOpen } from "lucide-react";
import { useSaved } from "../useSaved";
import type { Preferences } from "../reader/study/useStudy";
import { useAwake } from "../reader/useAwake";
import { useRibbons } from "../reader/useRibbons";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { chapterCatalog } from "@/lib/quran-data.json";
import ranges from "../family-circle/ranges.json";
import { usePosition } from "../reader/usePosition";
import { count, pageOf, startOf } from "./pages";
import styles from "./Mushaf.module.css";

const juzPages = ranges.map(({ first }) => pageOf(first.chapter, first.verse));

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
  if (!target) return <p role="status">Opening Mushaf…</p>;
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
  const [view, changeView] = useSaved<Preferences>("readingView", {
    focus: false,
    english: true,
    edition: "ms.basmeih",
  });
  const zoom = !!view.zoom;
  function setZoom(zoom: boolean) {
    changeView({ ...view, zoom });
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
  const name = chapterCatalog[current.chapter - 1].name;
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
    setCurrent(pin);
    if (next !== page) setLoaded(0);
    else if (loaded === page) setUnsaved(!save(pin));
    scroller.current?.scrollTo(0, 0);
    if (location.search) history.replaceState(null, "", "/mushaf");
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (dialog.current?.open || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") {
        setQuiet(false);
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

  return (
    <section
      className={styles.shell}
      data-quiet={quiet}
      data-theme={view.theme ?? "paper"}
      aria-label="Full-page Mushaf"
    >
      <header className={styles.bar}>
        {!quiet && <Link href={"/read?bookmark=" + ref}>Reader</Link>}
        <button
          className={styles.title}
          onClick={() => dialog.current?.showModal()}
          aria-haspopup="dialog"
          aria-label="Go to page, surah or juz"
        >
          <span>
            {name} · Juz {juz}
          </span>
          <ChevronDown size={15} />
        </button>
        {wide && (
          <button
            disabled={zoom}
            aria-pressed={spread}
            aria-label="Two-page spread"
            onClick={() => changeView({ ...view, spread: !spread })}
          >
            <BookOpen />
          </button>
        )}
        <button
          aria-label={saved ? "Remove page bookmark" : "Bookmark page"}
          aria-pressed={!!saved}
          onClick={() =>
            change(saved ?? current, saved ? undefined : "Reading")
          }
        >
          <Bookmark fill={saved ? "currentColor" : "none"} />
        </button>
        <button
          aria-label={zoom ? "Fit page" : "Enlarge page"}
          onClick={() => setZoom(!zoom)}
        >
          {zoom ? <ZoomOut /> : <ZoomIn />}
        </button>
        <button
          aria-label={quiet ? "Show controls" : "Hide controls"}
          onClick={() => setQuiet(!quiet)}
        >
          {quiet ? <Minimize /> : <Maximize />}
        </button>
      </header>
      <div
        className={styles.stage}
        data-spread={spread && page < count}
        ref={scroller}
        dir={zoom && !failed ? "rtl" : "ltr"}
        onClick={() => {
          if (quiet) setQuiet(false);
        }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current =
            e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchCancel={() => {
          touch.current = null;
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          if (!start || zoom || (window.visualViewport?.scale ?? 1) > 1) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) > Math.max(55, Math.abs(dy) * 2))
            go(Math.max(1, Math.min(count, page + step * Math.sign(dx))));
        }}
      >
        {failed ? (
          <div role="alert" className={styles.error}>
            <p>Page {page} couldn’t load. Check your connection.</p>
            <button
              onClick={() => {
                setRetry(retry + 1);
                setFailed(false);
              }}
            >
              Retry
            </button>
            <Link href={"/read?bookmark=" + ref}>Read as text</Link>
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
                <button onClick={() => setSecondFailed(0)}>
                  Retry page {page + 1}
                </button>
              ) : (
                <img
                  key={"left" + page}
                  className={styles.sheet}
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
      {error && <small role="alert">Bookmark storage unavailable</small>}
      {awakeFailed && <small>Keep awake unavailable</small>}
      {!quiet && (
        <progress aria-label="Mushaf page progress" value={page} max={count} />
      )}
      {unsaved && (
        <small role="status">This position could not be saved.</small>
      )}
      <footer className={styles.bar}>
        <button
          disabled={
            page === count ||
            (spread && page === count - 1 && secondFailed !== count)
          }
          aria-label="Next page"
          onClick={() => go(Math.min(count, page + step))}
        >
          <ChevronLeft />
          {!quiet && "Next"}
        </button>
        <button
          onClick={() => dialog.current?.showModal()}
          aria-haspopup="dialog"
        >
          <span aria-live="polite">
            {page}
            {spread && page < count ? "–" + (page + 1) : ""} / {count}
          </span>
        </button>
        <button
          disabled={page === 1}
          aria-label="Previous page"
          onClick={() => go(Math.max(1, page - step))}
        >
          {!quiet && "Previous"}
          <ChevronRight />
        </button>
      </footer>
      <dialog
        ref={dialog}
        className={styles.picker}
        aria-labelledby="jump-title"
      >
        <div className={styles.bar}>
          <h2 id="jump-title">Go to</h2>
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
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
            value={view.theme ?? "paper"}
            onChange={(e) =>
              changeView({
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
          reading position. Tap the page to restore hidden controls.
        </p>
        <Link href="/#quran">myMuslim home</Link>
        <small>Pages by MP3Quran · Index by Al Quran Cloud</small>
      </dialog>
    </section>
  );
}
