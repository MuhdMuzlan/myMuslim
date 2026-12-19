"use client";

import {
  AudioLines,
  BookOpen,
  EyeOff,
  Headphones,
  ListMusic,
  LoaderCircle,
  Pause,
  Play,
  Repeat1,
  SkipBack,
  SkipForward,
  Target,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  defaultChapter,
  defaultChapterSummary,
  listChapters,
  loadChapter,
  loadRecitation,
  type Chapter,
  type ChapterSummary,
  type Recitation,
} from "@/lib/quran";
import { Recall } from "../hafazan/Recall";
import { LocalPractice } from "./LocalPractice";
import styles from "./RecitationStudio.module.css";
import { useVoice, useRecording } from "../audio/hooks";
import { voices } from "../audio/tracks";

export type PassageSelection = { chapter: number; verse: number };
export type PracticeMode = "Listen & follow" | "Hafazan" | "Drill";

const modes = [
  {
    label: "Listen & follow",
    icon: AudioLines,
    description: "Follow the highlighted Arabic words as the reciter reads.",
  },
  {
    label: "Hafazan",
    icon: BookOpen,
    description: "Recite from memory, then reveal the ayah to check it.",
  },
  {
    label: "Drill",
    icon: Target,
    description: "Repeat one ayah and record yourself to listen back.",
  },
] as const;

function clockTime(seconds: number) {
  const total = Math.floor(Math.max(0, seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function atTime<T extends { start: number }>(items: T[], time: number) {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (items[middle].start <= time) low = middle + 1;
    else high = middle;
  }
  return items[low - 1];
}

export function RecitationStudio({
  selection,
  initialMode,
  onPractice,
}: {
  selection: PassageSelection;
  initialMode: PracticeMode;
  onPractice: () => void;
}) {
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [chapterId, setChapterId] = useState(selection.chapter);
  const [voice, changeVoice] = useVoice();
  const recording = useRecording(chapterId, voice);
  const [selectedVerse, setSelectedVerse] = useState(selection.verse);
  const [chapterData, setChapterData] = useState<Chapter | null>(
    selection.chapter === defaultChapter.id ? defaultChapter : null,
  );
  const [chapters, setChapters] = useState<ChapterSummary[]>([
    defaultChapterSummary,
  ]);
  const [recitationData, setRecitationData] = useState<{
    chapter: number;
    voice: number;
    audio: Recitation;
  } | null>(null);
  const [textError, setTextError] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loadingPlayback, setLoadingPlayback] = useState(false);
  const [time, setTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [repeat, setRepeat] = useState(initialMode === "Drill");
  const [revealedVerse, setRevealedVerse] = useState<number | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const queueRef = useRef<HTMLOListElement>(null);
  const pendingSeek = useRef<number | null>(null);
  const loopVerse = useRef(selectedVerse);
  const timeRef = useRef(0);
  const startTime = useRef(0);
  const heardEnough = useRef(false);

  const chapter = chapterData?.id === chapterId ? chapterData : null;
  const recitation =
    recitationData?.chapter === chapterId &&
    recitationData.voice === voice &&
    recording
      ? recitationData.audio
      : null;
  const duration = mediaDuration || recitation?.timings.at(-1)?.end || 0;
  const elapsed = Math.min(time, duration);
  const timedVerse = hasPlayed ? atTime(recitation?.timings ?? [], time) : null;
  const activeVerse = timedVerse?.verse ?? selectedVerse;
  const verse = chapter?.verses[activeVerse - 1];
  const activeWord =
    timedVerse && time < timedVerse.end
      ? atTime(timedVerse.words, time)?.position
      : undefined;
  const masked = mode === "Hafazan" && revealedVerse !== activeVerse;
  const hasWordTimings = Boolean(
    recitation?.timings[activeVerse - 1]?.words.length,
  );
  const canPlay = Boolean(recitation && chapter && !audioError && !capturing);

  useEffect(() => {
    const controller = new AbortController();
    listChapters(controller.signal)
      .then(setChapters)
      .catch(() => undefined);
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const controller = new AbortController();
    loadChapter(chapterId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setChapterData(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setTextError(true);
      });
    loadRecitation(chapterId, controller.signal, voice)
      .then((data) => {
        if (!controller.signal.aborted)
          setRecitationData({ chapter: chapterId, voice, audio: data });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setAudioError(
            "Recitation could not load. Check your connection and try again.",
          );
      });
    return () => controller.abort();
  }, [chapterId, attempt, voice]);

  useEffect(() => {
    if (!playing) return;
    const audio = audioRef.current;
    if (!audio) return;
    let frame = 0;
    let nextUpdate = 0;
    const tick = (timestamp: number) => {
      const loop =
        repeat &&
        recitation?.timings.find((item) => item.verse === loopVerse.current);
      if (loop && audio.currentTime >= loop.end && !audio.seeking)
        audio.currentTime = loop.start;
      if (timestamp >= nextUpdate) {
        timeRef.current = audio.currentTime;
        setTime(audio.currentTime);
        nextUpdate = timestamp + 36;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, recitation, repeat]);

  useEffect(() => {
    if (!queueRef.current) return;
    const queue = queueRef.current;
    const item = queue.querySelector<HTMLElement>(
      `[data-verse="${activeVerse}"]`,
    );
    if (!item) return;
    const listBounds = queue.getBoundingClientRect();
    const itemBounds = item.getBoundingClientRect();
    if (
      itemBounds.top < listBounds.top ||
      itemBounds.bottom > listBounds.bottom
    ) {
      queue.scrollTop +=
        itemBounds.top -
        listBounds.top -
        (queue.clientHeight - item.offsetHeight) / 2;
    }
  }, [activeVerse, chapter]);

  function updateTime(seconds: number) {
    timeRef.current = seconds;
    setTime(seconds);
  }

  function seek(seconds: number) {
    const audio = audioRef.current;
    if (audio && audio.readyState >= 1) audio.currentTime = seconds;
    else pendingSeek.current = seconds;
    startTime.current = seconds;
    updateTime(seconds);
  }

  function selectVerse(number: number) {
    setSelectedVerse(number);
    setRevealedVerse(null);
    loopVerse.current = number;
    const timing = recitation?.timings.find((item) => item.verse === number);
    if (timing) {
      seek(timing.start);
      setHasPlayed(!audioRef.current?.paused);
    }
  }

  function openChapter(id: number, first = 1) {
    if (capturing) return;
    audioRef.current?.pause();
    setChapterId(id);
    setChapterData(id === defaultChapter.id ? defaultChapter : null);
    setRecitationData(null);
    setTextError(false);
    setAudioError("");
    setPlaying(false);
    setLoadingPlayback(false);
    setHasPlayed(false);
    setSelectedVerse(first);
    setRevealedVerse(null);
    setMediaDuration(0);
    setCapturing(false);
    pendingSeek.current = null;
    loopVerse.current = first;
    heardEnough.current = false;
    startTime.current = 0;
    updateTime(0);
  }

  function setPracticeMode(next: PracticeMode) {
    if (next === mode || capturing) return;
    if (next === "Hafazan") {
      audioRef.current?.pause();
      selectVerse(activeVerse);
    }
    setMode(next);
    setRevealedVerse(null);
    if (next === "Drill") {
      selectVerse(activeVerse);
      setRepeat(true);
    } else if (mode === "Drill") setRepeat(false);
  }

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || !canPlay) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (!hasPlayed || audio.ended) {
      const timing = recitation?.timings.find(
        (item) =>
          item.verse ===
          (audio.ended ? (repeat ? loopVerse.current : 1) : selectedVerse),
      );
      if (timing) seek(timing.start);
    }
    setLoadingPlayback(true);
    try {
      await audio.play();
    } catch (error) {
      if (
        !(error instanceof DOMException && error.name === "AbortError") &&
        audio === audioRef.current
      ) {
        setAudioError(
          "Audio could not play. Try loading the recitation again.",
        );
      }
    } finally {
      if (audio === audioRef.current) setLoadingPlayback(false);
    }
  }

  function syncMedia(audio: HTMLAudioElement) {
    audio.playbackRate = speed;
    if (Number.isFinite(audio.duration)) setMediaDuration(audio.duration);
    if (pendingSeek.current !== null) {
      audio.currentTime = pendingSeek.current;
      pendingSeek.current = null;
    }
  }

  function confirmPractice(seconds: number) {
    if (heardEnough.current || seconds - startTime.current < 2) return;
    heardEnough.current = true;
    onPractice();
  }

  function retry() {
    setTextError(false);
    setAudioError("");
    setRecitationData(null);
    setPlaying(false);
    setLoadingPlayback(false);
    setHasPlayed(false);
    setSelectedVerse(activeVerse);
    setMediaDuration(0);
    setAttempt((current) => current + 1);
  }

  const selectedSummary =
    chapters.find((item) => item.id === chapterId) ?? chapter;
  const progressStyle = {
    "--progress": `${duration ? (elapsed / duration) * 100 : 0}%`,
  } as CSSProperties;

  return (
    <div className={`page ${styles.studio}`}>
      <header className={styles.heading}>
        <div>
          <h1>Recitation studio</h1>
          <a className={styles.recordJump} href="#local-practice-title">
            Record &amp; listen back ↓
          </a>
          <p>{modes.find((item) => item.label === mode)?.description}</p>
        </div>
        <div className={styles.modes} role="group" aria-label="Practice mode">
          {modes.map(({ label, icon: Icon }) => (
            <button
              type="button"
              key={label}
              aria-pressed={mode === label}
              onClick={() => setPracticeMode(label)}
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className={styles.workspace}>
        <section className={styles.stage} aria-label={`${mode} player`}>
          {recitation && (
            <audio
              key={`${chapterId}-${attempt}-${voice}`}
              ref={audioRef}
              src={recording?.url ?? recitation.source}
              preload="metadata"
              onLoadedMetadata={(event) => syncMedia(event.currentTarget)}
              onPlaying={() => {
                setHasPlayed(true);
                setPlaying(true);
                setLoadingPlayback(false);
              }}
              onWaiting={() => {
                if (!audioRef.current?.paused) setLoadingPlayback(true);
              }}
              onPause={(event) => {
                setPlaying(false);
                setLoadingPlayback(false);
                updateTime(event.currentTarget.currentTime);
              }}
              onSeeked={(event) => updateTime(event.currentTarget.currentTime)}
              onTimeUpdate={(event) =>
                confirmPractice(event.currentTarget.currentTime)
              }
              onEnded={(event) => {
                const audio = event.currentTarget;
                confirmPractice(audio.currentTime);
                const timing =
                  repeat &&
                  recitation.timings.find(
                    (item) => item.verse === loopVerse.current,
                  );
                if (timing) {
                  seek(timing.start);
                  void audio.play().catch(() => setPlaying(false));
                } else {
                  setPlaying(false);
                  updateTime(audio.currentTime);
                }
              }}
              onError={() => {
                setPlaying(false);
                setLoadingPlayback(false);
                setAudioError(
                  "The audio stream is unavailable. Try again in a moment.",
                );
              }}
            />
          )}

          <div className={styles.stageTop}>
            <div className={styles.surahName}>
              <Headphones size={19} aria-hidden="true" />
              <div>
                <h2>{selectedSummary?.name ?? `Surah ${chapterId}`}</h2>
                <select
                  aria-label="Reciter"
                  disabled={capturing}
                  value={voice}
                  className={styles.voice}
                  onChange={(e) => {
                    openChapter(chapterId, activeVerse);
                    changeVoice(Number(e.target.value));
                  }}
                >
                  {voices.map((v, i) => (
                    <option key={v.code} value={i}>
                      {v.name}
                    </option>
                  ))}
                </select>
                {recording?.url && <span>Downloaded</span>}
              </div>
            </div>
            {chapter && (
              <div className={styles.ayahCounter}>
                Ayah <strong>{activeVerse}</strong>
                <span>/ {chapter.verseCount}</span>
              </div>
            )}
          </div>

          <div className={styles.readingArea}>
            <div className={styles.arch} aria-hidden="true" />
            {verse ? (
              <>
                {masked ? (
                  <div className={styles.hiddenVerse}>
                    <EyeOff size={26} aria-hidden="true" />
                    <p>Recite ayah {activeVerse} from memory</p>
                  </div>
                ) : (
                  <>
                    <p className={styles.words} lang="ar" dir="rtl">
                      {verse.words.map(({ position, text }, index) => (
                        <span
                          key={position}
                          data-current={
                            activeWord === position ? "true" : undefined
                          }
                        >
                          {index > 0 ? " " : ""}
                          {text}
                        </span>
                      ))}
                    </p>
                    {verse.translation && (
                      <p className={styles.translation}>{verse.translation}</p>
                    )}
                  </>
                )}
                {mode === "Hafazan" && (
                  <Recall
                    key={chapterId + ":" + activeVerse}
                    id={chapterId + ":" + activeVerse}
                    masked={masked}
                    words={verse.words}
                    reveal={(visible) => {
                      audioRef.current?.pause();
                      setRevealedVerse(visible ? activeVerse : null);
                    }}
                    next={
                      chapter && activeVerse < chapter.verseCount
                        ? chapterId + ":" + (activeVerse + 1)
                        : chapter &&
                            activeVerse === chapter.verseCount &&
                            chapterId < 114
                          ? chapterId + 1 + ":1"
                          : undefined
                    }
                    go={(id) => {
                      const [c, v] = id.split(":").map(Number);
                      audioRef.current?.pause();
                      if (c !== chapterId) openChapter(c, v);
                      else selectVerse(v);
                    }}
                  />
                )}
              </>
            ) : (
              <p className={styles.translation} role="status">
                {textError
                  ? "This surah could not load."
                  : "Loading the surah…"}
              </p>
            )}
          </div>

          <div className={styles.player}>
            <div className={styles.timeline}>
              <span>{clockTime(elapsed)}</span>
              <input
                aria-label="Recitation position"
                aria-valuetext={`${clockTime(elapsed)} of ${clockTime(duration)}`}
                type="range"
                min="0"
                max={duration || 1}
                step="0.01"
                value={elapsed}
                style={progressStyle}
                disabled={!canPlay || !duration}
                onChange={(event) => {
                  const seconds = Number(event.target.value);
                  const target =
                    atTime(recitation?.timings ?? [], seconds)?.verse ?? 1;
                  loopVerse.current = target;
                  setRevealedVerse(null);
                  setSelectedVerse(target);
                  setHasPlayed(true);
                  seek(seconds);
                }}
              />
              <span>{duration ? clockTime(duration) : "–:––"}</span>
            </div>
            <div className={styles.transport}>
              <div
                className={styles.sync}
                title={
                  hasWordTimings
                    ? "Words follow the recorded recitation"
                    : undefined
                }
              >
                <AudioLines size={16} aria-hidden="true" />
                {recitation
                  ? hasWordTimings
                    ? "Word sync"
                    : "Ayah sync"
                  : "Audio"}
              </div>
              <div className={styles.playback}>
                <button
                  className={styles.skip}
                  type="button"
                  aria-label="Previous ayah"
                  disabled={!verse || activeVerse <= 1}
                  onClick={() => selectVerse(activeVerse - 1)}
                >
                  <SkipBack size={20} aria-hidden="true" />
                </button>
                <button
                  className={styles.play}
                  type="button"
                  disabled={!canPlay}
                  aria-label={
                    playing || loadingPlayback
                      ? "Pause recitation"
                      : "Play recitation"
                  }
                  onClick={() => void togglePlayback()}
                >
                  {loadingPlayback ? (
                    <LoaderCircle
                      size={24}
                      className={styles.spinner}
                      aria-hidden="true"
                    />
                  ) : playing ? (
                    <Pause size={23} fill="currentColor" aria-hidden="true" />
                  ) : (
                    <Play size={23} fill="currentColor" aria-hidden="true" />
                  )}
                </button>
                <button
                  className={styles.skip}
                  type="button"
                  aria-label="Next ayah"
                  disabled={!verse || activeVerse >= (chapter?.verseCount ?? 1)}
                  onClick={() => selectVerse(activeVerse + 1)}
                >
                  <SkipForward size={20} aria-hidden="true" />
                </button>
              </div>
              <div className={styles.playerOptions}>
                <button
                  className={styles.stageOption}
                  type="button"
                  aria-label="Repeat current ayah"
                  aria-pressed={repeat}
                  title="Repeat current ayah"
                  onClick={() => {
                    loopVerse.current = activeVerse;
                    setRepeat(!repeat);
                  }}
                >
                  <Repeat1 size={19} aria-hidden="true" />
                </button>
                <select
                  className={styles.speed}
                  aria-label="Playback speed"
                  value={speed}
                  onChange={(event) => {
                    const rate = Number(event.target.value);
                    setSpeed(rate);
                    if (audioRef.current) audioRef.current.playbackRate = rate;
                  }}
                >
                  <option value="0.75">0.75×</option>
                  <option value="1">1×</option>
                  <option value="1.25">1.25×</option>
                </select>
              </div>
            </div>
            {textError || audioError ? (
              <div className={styles.playerMessage} role="status">
                <span>
                  {audioError || "Check your connection to load this surah."}
                </span>
                <button
                  type="button"
                  className={styles.stageOption}
                  onClick={retry}
                >
                  Try again
                </button>
              </div>
            ) : (
              !recitation && (
                <div className={styles.playerMessage} role="status">
                  Loading recitation…
                </div>
              )
            )}
          </div>
        </section>

        <aside className={styles.queue} aria-label="Ayah queue">
          <div className={styles.queueHeader}>
            <h2>
              <ListMusic size={21} aria-hidden="true" /> Ayah queue
            </h2>
            <label className={styles.surahSelect}>
              <span>Surah</span>
              <select
                value={chapterId}
                onChange={(event) => openChapter(Number(event.target.value))}
              >
                {!chapters.some((item) => item.id === chapterId) && (
                  <option value={chapterId}>
                    {selectedSummary?.name ?? `Surah ${chapterId}`}
                  </option>
                )}
                {chapters.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id}. {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ol className={styles.ayahList} ref={queueRef}>
            {chapter?.verses.map((item) => (
              <li key={item.number} data-verse={item.number}>
                <button
                  type="button"
                  aria-label={`Go to ayah ${item.number}`}
                  aria-current={
                    item.number === activeVerse ? "true" : undefined
                  }
                  onClick={() => selectVerse(item.number)}
                >
                  <span className={styles.queueNumber}>{item.number}</span>
                  <span className={styles.queueArabic} lang="ar" dir="rtl">
                    {mode === "Hafazan" ? `آية ${item.number}` : item.arabic}
                  </span>
                  {item.number === activeVerse && (
                    <AudioLines
                      size={16}
                      className={styles.queueMarker}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            ))}
          </ol>
        </aside>
      </div>

      <LocalPractice
        reference={chapterId + ":" + activeVerse}
        onCaptureChange={(active) => {
          if (active) audioRef.current?.pause();
          setCapturing(active);
        }}
        onComplete={onPractice}
      />
    </div>
  );
}
