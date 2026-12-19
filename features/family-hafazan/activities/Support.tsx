import { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { loadRecitation, loadTranslation, type VerseTiming } from "@/lib/quran";
import { useRecording, useVoice } from "../../audio/hooks";
import { voices } from "../../audio/tracks";
import s from "../Family.module.css";

export function Listen({ chapter, verse }: { chapter: number; verse: number }) {
  const [voice] = useVoice();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, set] = useState(false);
  const [failed, fail] = useState(false);
  const recording = useRecording(chapter, voice);
  const [clip, save] = useState<{ url: string; timing: VerseTiming }>();
  useEffect(() => {
    const url = recording?.url;
    if (!url) return;
    const controller = new AbortController();
    loadRecitation(chapter, controller.signal, voice)
      .then((r) => {
        const timing = r.timings.find((t) => t.verse === verse);
        if (timing && !controller.signal.aborted) save({ url, timing });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [recording, chapter, verse, voice]);
  useEffect(() => {
    const a = audio.current;
    return () => a?.pause();
  }, []);
  const local = clip?.url === recording?.url ? clip : undefined;
  const src =
    local?.url ??
    "https://everyayah.com/data/" +
      voices[voice].ayah +
      "/" +
      String(chapter).padStart(3, "0") +
      String(verse).padStart(3, "0") +
      ".mp3";
  return (
    <>
      <audio
        ref={audio}
        preload="none"
        src={src}
        onPlaying={() => set(true)}
        onPause={() => set(false)}
        onEnded={() => set(false)}
        onTimeUpdate={(e) => {
          if (local && e.currentTarget.currentTime >= local.timing.end)
            e.currentTarget.pause();
        }}
        onError={() => {
          fail(true);
          set(false);
        }}
      />
      <button
        onClick={() => {
          const a = audio.current!;
          if (!a.paused) {
            a.pause();
            return;
          }
          if (failed) a.load();
          fail(false);
          a.currentTime = local?.timing.start ?? 0;
          void a.play().catch((e) => {
            if (e.name !== "AbortError") fail(true);
          });
        }}
      >
        <Volume2 size={17} />
        {playing ? "Pause" : failed ? "Retry audio" : "Listen"}
      </button>
      {failed && (
        <small role="status">
          Audio unavailable. You can still recite together.
        </small>
      )}
    </>
  );
}

export function Meaning({
  chapter,
  verse,
}: {
  chapter: number;
  verse: number;
}) {
  const [language, set] = useState<"ms.basmeih" | "en.sahih">("ms.basmeih");
  const [value, show] = useState<string>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    loadTranslation(chapter, language, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) show(data[verse - 1]);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) show("");
      });
    return () => ctrl.abort();
  }, [language, chapter, verse, attempt]);
  return (
    <details>
      <summary>Ayah meaning</summary>
      <div className={s.row}>
        {(["ms.basmeih", "en.sahih"] as const).map((l) => (
          <button
            key={l}
            aria-pressed={l === language}
            onClick={() => {
              if (l !== language) {
                show(undefined);
                set(l);
              }
            }}
          >
            {l === "ms.basmeih" ? "Bahasa Melayu" : "English"}
          </button>
        ))}
      </div>
      {value === undefined ? (
        <p role="status">Loading…</p>
      ) : value ? (
        <>
          <p lang={language === "ms.basmeih" ? "ms" : "en"}>{value}</p>
          <small>
            {language === "ms.basmeih"
              ? "Abdullah Muhammad Basmeih"
              : "Saheeh International"}
          </small>
        </>
      ) : (
        <button
          onClick={() => {
            show(undefined);
            retry(attempt + 1);
          }}
        >
          Retry translation
        </button>
      )}
    </details>
  );
}
