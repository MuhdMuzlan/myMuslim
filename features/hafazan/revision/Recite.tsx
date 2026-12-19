import { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { useVoice, useRecording } from "../../audio/hooks";
import { voices } from "../../audio/tracks";
import { loadRecitation, type VerseTiming } from "@/lib/quran";
import s from "../Hafazan.module.css";

function useClip(id: string, voice: number) {
  const [chapter, verse] = id.split(":").map(Number);
  const file = useRecording(chapter, voice);
  const [saved, set] = useState<{
    url: string;
    id: string;
    timing: VerseTiming;
  }>();
  useEffect(() => {
    const url = file?.url;
    if (!url) return;
    const request = new AbortController();
    loadRecitation(chapter, request.signal, voice)
      .then((data) => {
        const timing = data.timings.find((t) => t.verse === verse);
        if (timing && !request.signal.aborted) set({ url, id, timing });
      })
      .catch(() => {});
    return () => request.abort();
  }, [id, file, voice, chapter, verse]);
  if (saved && saved.url === file?.url && saved.id === id) return saved;
  return {
    url:
      "https://everyayah.com/data/" +
      voices[voice].ayah +
      "/" +
      String(chapter).padStart(3, "0") +
      String(verse).padStart(3, "0") +
      ".mp3",
    id,
    timing: undefined,
  };
}

export function Recite({
  ids,
  repeating = false,
}: {
  ids: string[];
  repeating?: boolean;
}) {
  const [voice] = useVoice();
  const a = useClip(ids[0], voice),
    b = useClip(ids[1] ?? ids[0], voice);
  const [pass, setPass] = useState(0),
    [slow, setSlow] = useState(false),
    [failed, fail] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const queue = useRef<(typeof a)[]>([]);
  const cursor = useRef(0);
  const signature = ids.join(",");
  useEffect(() => {
    const el = audio.current;
    setPass(0);
    fail(false);
    return () => {
      queue.current = [];
      el?.pause();
    };
  }, [signature, voice]);
  function stop() {
    queue.current = [];
    audio.current?.pause();
    setPass(0);
  }
  function error() {
    stop();
    fail(true);
  }
  function play(i: number) {
    const el = audio.current,
      clip = queue.current[i];
    if (!el || !clip) {
      stop();
      return;
    }
    cursor.current = i;
    setPass(i + 1);
    if (el.src !== clip.url || el.error) el.src = clip.url;
    el.currentTime = clip.timing?.start ?? 0;
    el.playbackRate = slow ? 0.75 : 1;
    void el.play().catch((e) => {
      if (e.name !== "AbortError" && audio.current === el) error();
    });
  }
  function next() {
    if (queue.current.length) play(cursor.current + 1);
  }
  return (
    <div className={s.row}>
      <audio
        ref={audio}
        preload="none"
        onError={error}
        onEnded={next}
        onPause={(e) => {
          if (e.currentTarget.paused && !e.currentTarget.ended) stop();
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const clip = queue.current[cursor.current];
          if (
            clip?.timing &&
            !el.paused &&
            !el.ended &&
            !el.seeking &&
            el.currentTime >= clip.timing.end
          )
            next();
        }}
      />
      <button
        onClick={() => {
          if (pass) {
            stop();
            return;
          }
          fail(false);
          queue.current = ids.length > 1 ? [a, b] : repeating ? [a, a, a] : [a];
          play(0);
        }}
      >
        <Volume2 size={17} />
        {pass
          ? "Stop · " + pass + "/" + queue.current.length
          : failed
            ? "Retry audio"
            : ids.length > 1
              ? "Listen to both"
              : repeating
                ? "Listen 3×"
                : "Play ayah"}
      </button>
      <button
        aria-pressed={slow}
        onClick={() => {
          if (audio.current) audio.current.playbackRate = slow ? 1 : 0.75;
          setSlow(!slow);
        }}
      >
        Slow · 0.75×
      </button>
      <small>
        {failed
          ? "Audio unavailable. Check your connection or download the surah in Audio."
          : voices[voice].name +
            (pass ? " · " + queue.current[pass - 1]?.id : "")}
      </small>
    </div>
  );
}
