import { useEffect, useRef, useState } from "react";
import { loadChapter, type Chapter } from "@/lib/quran";
import { rangeText } from "./model";
import s from "./Night.module.css";
export function Reading({
  chapter,
  first,
  last,
  finish,
  marker,
  mark,
  pause,
  busy,
}: {
  chapter: number;
  first: number;
  last: number;
  marker?: number | null;
  mark?: (next?: number) => void;
  finish?: () => void;
  pause?: (next: number) => void;
  busy: boolean;
}) {
  const [data, set] = useState<Chapter>(),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0),
    [english, translate] = useState(true);
  const [playing, play] = useState(0),
    [message, say] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const c = new AbortController();
    fail(false);
    loadChapter(chapter, c.signal)
      .then((d) => {
        if (!c.signal.aborted) set(d);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [chapter, attempt]);
  const initial = useRef(marker);
  const target = useRef<HTMLElement>(null);
  useEffect(() => {
    if (data && initial.current)
      target.current?.scrollIntoView({ block: "start" });
  }, [data]);
  if (error)
    return (
      <p role="alert">
        Couldn’t load this surah.{" "}
        <button onClick={() => retry(attempt + 1)}>Try again</button>
      </p>
    );
  if (!data) return <p role="status">Opening your passage…</p>;
  return (
    <div className={s.read}>
      <div className={s.line}>
        <b>{rangeText(first, last)}</b>
        <button aria-pressed={english} onClick={() => translate(!english)}>
          Translation
        </button>
      </div>
      <small>
        {finish
          ? "Your turn · Confirm completion after reading."
          : "Follow along · This won’t change the family total."}
      </small>
      <audio
        ref={audio}
        onEnded={() => play(0)}
        onError={() => {
          play(0);
          say("Audio unavailable. You can still read this passage.");
        }}
      />
      {data.verses.slice(first - 1, last).map((v) => (
        <article
          key={v.number}
          ref={v.number === initial.current ? target : undefined}
        >
          <div className={s.line}>
            <b>
              {chapter}:{v.number}
            </b>
            <button
              aria-label={
                (playing === v.number ? "Pause" : "Listen to") +
                " ayah " +
                v.number
              }
              onClick={() => {
                const a = audio.current!;
                say("");
                if (playing === v.number) {
                  a.pause();
                  play(0);
                  return;
                }
                a.src =
                  "https://everyayah.com/data/Alafasy_128kbps/" +
                  String(chapter).padStart(3, "0") +
                  String(v.number).padStart(3, "0") +
                  ".mp3";
                play(v.number);
                a.play().catch(() => {
                  if (a.paused) {
                    play(0);
                    say("Unable to play this ayah.");
                  }
                });
              }}
            >
              {playing === v.number ? "Pause" : "Listen"}
            </button>
          </div>
          {message && <small role="status">{message}</small>}
          <p lang="ar" dir="rtl">
            {v.arabic}
          </p>
          {english && <p>{v.translation}</p>}
          <div className={s.tools}>
            {mark && (
              <button
                aria-pressed={marker === v.number}
                disabled={busy}
                onClick={() => mark(marker === v.number ? undefined : v.number)}
              >
                {marker === v.number
                  ? "Saved privately · Clear"
                  : "Save place at " + chapter + ":" + v.number}
              </button>
            )}
            {pause && v.number < last && (
              <button disabled={busy} onClick={() => pause(v.number + 1)}>
                Hand off from {chapter}:{v.number + 1}
              </button>
            )}
          </div>
        </article>
      ))}
      {finish && (
        <button className={s.main} disabled={busy} onClick={finish}>
          I finished through {chapter}:{last}
        </button>
      )}
    </div>
  );
}
