import { useEffect, useRef, useState, type RefObject } from "react";
import { loadRecitation } from "@/lib/quran";
import { stream, trackKey, validTrack, voices, type Track } from "./tracks";
import { sequence, type Step } from "./playback";
import { chapterCatalog } from "@/lib/quran-data.json";

export function usePlayback(
  player: RefObject<HTMLAudioElement | null>,
  track: Track,
  play: () => void,
  advance: () => void,
  previous: (delta: number) => void,
) {
  const [active, setActive] = useState(false),
    [playing, setPlaying] = useState(false);
  const [elapsed, time] = useState(0),
    [duration, length] = useState(0);
  const [speed, rate] = useState(1),
    [sleep, timer] = useState(0),
    [left, remaining] = useState(0);
  const [auto, toggle] = useState(false);
  const [recent, remember] = useState<Track[]>([]);
  const [message, tell] = useState("");
  const [segment, show] = useState<Step>();
  const [preparing, loading] = useState(false);
  const request = useRef<AbortController | null>(null),
    steps = useRef<Step[]>([]);
  const until = useRef(0);
  const key = trackKey(track);
  const handlersRef = useRef({ previous, play });
  useEffect(() => {
    handlersRef.current = { previous, play };
  });
  useEffect(() => {
    if (!playing || !segment) return;
    const id = setInterval(() => {
      const a = player.current;
      if (
        a &&
        !a.paused &&
        !a.seeking &&
        !a.ended &&
        steps.current[0] === segment &&
        a.currentTime >= segment.end
      )
        nextStep();
    }, 50);
    return () => clearInterval(id);
  }, [playing, segment]);
  useEffect(() => {
    try {
      const entries = JSON.parse(
        localStorage.getItem("myMuslim:recentAudio") ?? "[]",
      );
      if (Array.isArray(entries))
        remember(entries.filter(validTrack).slice(0, 6));
      const r = Number(localStorage.getItem("myMuslim:speed"));
      if ([0.5, 0.75, 1, 1.25, 1.5, 2].includes(r)) rate(r);
    } catch {}
  }, []);
  function cancel() {
    request.current?.abort();
    request.current = null;
    loading(false);
    steps.current = [];
    show(undefined);
    tell("");
  }
  function stop() {
    cancel();
    player.current?.pause();
    setActive(false);
    timer(0);
    until.current = 0;
  }
  function setTimer(min: number) {
    timer(min);
    until.current = min > 0 ? Date.now() + 60000 * min : 0;
    remaining(Math.max(0, min * 60));
    tell("");
  }
  function expired() {
    if (!until.current || Date.now() < until.current) return false;
    setTimer(0);
    player.current?.pause();
    tell("Sleep timer finished.");
    return true;
  }
  useEffect(() => {
    if (sleep <= 0) return;
    const tick = () => {
      if (!expired()) remaining(Math.ceil((until.current - Date.now()) / 1000));
    };
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [sleep]);
  useEffect(() => {
    if (player.current) {
      player.current.defaultPlaybackRate = speed;
      player.current.playbackRate = speed;
    }
    try {
      localStorage.setItem("myMuslim:speed", String(speed));
    } catch {}
  }, [speed]);
  useEffect(() => () => request.current?.abort(), []);
  function started() {
    if (expired()) return;
    if (playing) return;
    setActive(true);
    setPlaying(true);
    tell("");
    const next = [track, ...recent.filter((t) => trackKey(t) !== key)].slice(
      0,
      6,
    );
    remember(next);
    try {
      localStorage.setItem("myMuslim:recentAudio", JSON.stringify(next));
    } catch {}
  }
  function nextStep() {
    const a = player.current!;
    steps.current.shift();
    const next = steps.current[0];
    show(next);
    if (next) {
      a.currentTime = next.start;
      if (a.paused) play();
    } else {
      a.pause();
      tell("Practice complete.");
    }
  }
  function update() {
    const a = player.current!;
    time(a.currentTime);
    if (expired() || a.paused || a.seeking || a.ended) return;
    const step = steps.current[0];
    if (step && a.currentTime >= step.end) nextStep();
  }
  function end() {
    if (expired()) return;
    if (steps.current.length) {
      nextStep();
      return;
    }
    if (sleep === -1) {
      setTimer(0);
      tell("Stopped at the end of the surah.");
      return;
    }
    advance();
  }
  async function practise(
    first: number,
    last: number,
    times: number,
    each: boolean,
  ) {
    const a = player.current!;
    a.pause();
    cancel();
    const abort = new AbortController();
    request.current = abort;
    loading(true);
    const timeout = setTimeout(() => abort.abort(), 20000);
    try {
      const data = await loadRecitation(
        track.chapter,
        abort.signal,
        track.voice,
      );
      abort.signal.throwIfAborted();
      if (data.source !== stream(track)) throw Error();
      const plan = sequence(data.timings, first, last, times, each);
      a.currentTime = plan[0].start;
      steps.current = plan;
      show(plan[0]);
      play();
    } catch {
      if (request.current === abort)
        tell(
          "Ayah timings unavailable. Check the passage or try another reciter.",
        );
    } finally {
      clearTimeout(timeout);
      if (request.current === abort) loading(false);
    }
  }
  useEffect(() => {
    if (!active || !("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => handlersRef.current.play()],
      ["pause", () => player.current?.pause()],
      ["previoustrack", () => handlersRef.current.previous(-1)],
      ["nexttrack", () => handlersRef.current.previous(1)],
    ];
    try {
      session.metadata = new MediaMetadata({
        title: chapterCatalog[track.chapter - 1].name,
        artist: voices[track.voice].name,
        album: "myMuslim",
      });
    } catch {}
    for (const [action, fn] of handlers)
      try {
        session.setActionHandler(action, fn);
      } catch {}
    return () => {
      for (const [action] of handlers)
        try {
          session.setActionHandler(action, null);
        } catch {}
      session.metadata = null;
    };
  }, [active, key]);
  return {
    playing,
    active,
    elapsed,
    duration,
    speed,
    rate,
    sleep,
    left,
    setTimer,
    auto,
    toggle,
    recent,
    message,
    segment,
    preparing,
    cancel,
    stop,
    practise,
    togglePlay: () => {
      const a = player.current!;
      if (a.paused) play();
      else a.pause();
    },
    seek: (n: number) => {
      cancel();
      player.current!.currentTime = n;
      time(n);
    },
    events: {
      onPlaying: started,
      onPause: () => setPlaying(false),
      onTimeUpdate: update,
      onEnded: end,
      onLoadedMetadata: () => {
        const a = player.current!;
        a.playbackRate = speed;
        length(a.duration);
        if (steps.current.length) a.currentTime = steps.current[0].start;
      },
      onEmptied: () => {
        time(0);
        length(0);
        setPlaying(false);
      },
    },
  };
}
