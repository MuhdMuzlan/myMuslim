"use client";
import { useState, useEffect, useRef } from "react";
import { useAccount } from "../../account/Session";
import { type Card, rateWord, loadCards } from "./model";
import styles from "./Vocabulary.module.css";
import Link from "next/link";
import { BookMarked, X } from "lucide-react";
function useCards() {
  const { profile } = useAccount();
  const key = "myMuslim:words:v1:" + (profile?.id ?? "guest");
  const [cards, set] = useState<Card[]>([]);
  const [error, warn] = useState(false);
  useEffect(() => {
    function read() {
      try {
        set(loadCards(localStorage.getItem(key)));
      } catch {
        warn(true);
      }
    }
    read();
    window.addEventListener("storage", read);
    window.addEventListener("vocabulary-change", read);
    return () => {
      window.removeEventListener("storage", read);
      window.removeEventListener("vocabulary-change", read);
    };
  }, [key]);
  function save(next: Card[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      set(next);
      warn(false);
      window.dispatchEvent(new Event("vocabulary-change"));
    } catch {
      warn(true);
    }
  }
  return { cards, save, error };
}
export function SaveWord({
  id,
  arabic,
  roman,
  meaning,
}: Omit<Card, "level" | "due">) {
  const { cards, save, error } = useCards();
  const saved = cards.some((c) => c.id === id);
  return (
    <div>
      <button
        className={styles.launch}
        aria-pressed={saved}
        onClick={() =>
          save(
            saved
              ? cards.filter((c) => c.id !== id)
              : [...cards, { id, arabic, roman, meaning, level: 0, due: 0 }],
          )
        }
      >
        <BookMarked size={16} />
        {saved ? "Saved · Remove" : "Save to vocabulary"}
      </button>
      {error && <p role="alert">Unable to save words in this browser.</p>}
    </div>
  );
}
export function Vocabulary() {
  const { cards, save, error } = useCards();
  const dialog = useRef<HTMLDialogElement>(null);
  const [ids, queue] = useState<string[]>([]),
    [revealed, reveal] = useState(false);
  const [done, finish] = useState(0);
  const current = cards.find((c) => c.id === ids[0]);
  const due = cards.filter((c) => c.due <= Date.now());
  function start(all = false) {
    queue((all ? cards : due).map((c) => c.id));
    reveal(false);
    finish(0);
  }
  function rate(known: boolean) {
    save(
      cards.map((c) =>
        c.id === current?.id ? rateWord(c, known, Date.now()) : c,
      ),
    );
    queue(ids.slice(1));
    reveal(false);
    finish(done + 1);
  }
  return (
    <>
      <button
        className={styles.launch}
        onClick={() => {
          start();
          dialog.current?.showModal();
        }}
      >
        <BookMarked size={17} />
        Vocabulary · {cards.length}
      </button>
      <dialog
        aria-label="Vocabulary review"
        className={styles.dialog}
        ref={dialog}
      >
        <header>
          <strong>Vocabulary review</strong>
          <button
            aria-label="Close vocabulary"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </header>
        {error && <p role="alert">Vocabulary storage unavailable.</p>}
        {current ? (
          <div key={current.id}>
            <small>
              Ayah {current.id.split(":").slice(0, 2).join(":")} · Word{" "}
              {current.id.split(":")[2]} · {ids.length} left
            </small>
            <p className={styles.arabic} lang="ar" dir="rtl">
              {current.arabic}
            </p>
            {revealed ? (
              <>
                <span>{current.roman}</span>
                <h3>{current.meaning}</h3>
                <button onClick={() => rate(false)}>Review again</button>{" "}
                <button onClick={() => rate(true)}>Remembered</button>
              </>
            ) : (
              <button onClick={() => reveal(true)}>Show meaning</button>
            )}
          </div>
        ) : cards.length ? (
          <>
            <h3>{done ? done + " reviewed" : "All caught up"}</h3>
            {due.length > 0 && (
              <button onClick={() => start()}>Retry {due.length} due</button>
            )}{" "}
            <button onClick={() => start(true)}>Review all</button>
          </>
        ) : (
          <p>
            Enable Word by word under Aa in the reader, tap an Arabic word, then
            choose Save to vocabulary.
          </p>
        )}
        <p>
          <small>
            Saved on this device · English word meanings from Quran.com.
            Remembered words return after 1, 3, 7, 14 and 30 days.
          </small>
        </p>
        {cards.length > 0 && (
          <details>
            <summary>All saved words ({cards.length})</summary>
            {cards.map((c) => (
              <section key={c.id}>
                <Link
                  href={
                    "/read?bookmark=" + c.id.split(":").slice(0, 2).join(":")
                  }
                  onClick={() => dialog.current?.close()}
                >
                  <b dir="rtl" lang="ar">
                    {c.arabic}
                  </b>{" "}
                  · {c.meaning}
                </Link>
                <button
                  onClick={() => {
                    save(cards.filter((x) => x.id !== c.id));
                    queue(ids.filter((id) => id !== c.id));
                    if (c.id === current?.id) reveal(false);
                  }}
                >
                  Remove
                </button>
              </section>
            ))}
          </details>
        )}
      </dialog>
    </>
  );
}
