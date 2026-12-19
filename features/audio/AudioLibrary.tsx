"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Headphones,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from "lucide-react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { useVoice, useRecording } from "./hooks";
import {
  formatSize,
  stream,
  trackKey,
  voices,
  missingTracks,
  nextTrack,
  type Track,
} from "./tracks";
import { useLists } from "./playlists/useLists";
import { listDownloads, storeTrack, type Summary } from "./downloads/storage";
import { download } from "./downloads/download";
import css from "./AudioLibrary.module.css";

const title = (track: Track) => chapterCatalog[track.chapter - 1].name;
export function AudioLibrary() {
  const [voice, changeVoice] = useVoice();
  const [chapter, setChapter] = useState(1);
  const track = { chapter, voice },
    key = trackKey(track);
  const { lists, save, warning } = useLists();
  const [index, select] = useState(0);
  const list = lists[index];
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<Summary[]>([]);
  const remaining = missingTracks(list.tracks, saved);
  const [storageError, setStorageError] = useState(false);
  const [status, tell] = useState("");
  const [task, setTask] = useState<{
    track: Track;
    received: number;
    total: number;
    step: string;
  } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const [size, setSize] = useState<{ key: string; bytes: number }>();
  const [revision, refresh] = useState(0);
  const recording = useRecording(chapter, voice, revision);
  const player = useRef<HTMLAudioElement>(null);
  const autoplay = useRef(false);
  const [queued, queue] = useState(false);
  const [error, setError] = useState("");
  const [repeat, setRepeat] = useState(false);
  const current = list.tracks.findIndex((t) => trackKey(t) === key);
  const downloaded = saved.find((d) => d.key === key);
  const [installed, setInstalled] = useState(false);

  async function updateDownloads() {
    try {
      setSaved(await listDownloads());
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  useEffect(() => {
    void updateDownloads();
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.ready.then(() => setInstalled(true));
    return () => controller.current?.abort();
  }, []);
  useEffect(() => {
    if (downloaded) return;
    const abort = new AbortController();
    fetch(stream({ chapter, voice }), { method: "HEAD", signal: abort.signal })
      .then((r) => {
        if (r.ok && !abort.signal.aborted)
          setSize({ key, bytes: Number(r.headers.get("content-length")) });
      })
      .catch(() => {});
    return () => abort.abort();
  }, [chapter, voice, key, downloaded]);

  function play() {
    const audio = player.current;
    if (!audio) return;
    void audio.play().catch((e) => {
      if (e.name !== "AbortError")
        setError(
          e.name === "NotAllowedError"
            ? "Press Play to start this recording."
            : "Cannot play this recording. Check your connection or choose a download.",
        );
    });
  }
  useEffect(() => {
    if (recording && autoplay.current) {
      autoplay.current = false;
      play();
    }
  }, [recording]);
  function choose(next: Track, start = false, inList = false) {
    tell("");
    const audio = player.current;
    audio?.pause();
    setError("");
    queue(inList);
    changeVoice(next.voice);
    setChapter(next.chapter);
    if (trackKey(next) === key && recording) {
      if (audio) audio.currentTime = 0;
      if (start) play();
    } else autoplay.current = start;
  }
  function advance() {
    if (!queued || current < 0) return;
    const next = nextTrack(list.tracks, current, repeat);
    if (next) choose(next, true, true);
    else {
      queue(false);
      tell("Playlist finished.");
    }
  }
  function edit(tracks: Track[]) {
    tell("");
    save(lists.map((l, i) => (i === index ? { ...l, tracks } : l)));
    if (!tracks.some((t) => trackKey(t) === key)) queue(false);
  }
  function move(i: number, delta: number) {
    const tracks = list.tracks.slice();
    const [item] = tracks.splice(i, 1);
    tracks.splice(i + delta, 0, item);
    edit(tracks);
  }
  async function get(tracks: Track[]) {
    if (controller.current || !tracks.length) return;
    const abort = new AbortController();
    controller.current = abort;
    tell("");
    let item = tracks[0];
    try {
      for (const [i, entry] of tracks.entries()) {
        item = entry;
        abort.signal.throwIfAborted();
        const step =
          tracks.length > 1 ? i + 1 + " / " + tracks.length + " · " : "";
        setTask({ track: item, received: 0, total: 0, step });
        let last = 0;
        await download(item, abort.signal, (received, total) => {
          if (Date.now() - last > 150 || received === total) {
            last = Date.now();
            setTask({ track: item, received, total, step });
          }
        });
        await updateDownloads();
        if (player.current?.paused && player.current.src === stream(item))
          refresh((n) => n + 1);
      }
      tell(
        (tracks.length === 1 ? title(item) : tracks.length + " recordings") +
          " saved with Arabic, Malay and English.",
      );
    } catch (e) {
      tell(
        abort.signal.aborted
          ? "Download cancelled. Completed recordings are still saved."
          : e instanceof DOMException && e.name === "QuotaExceededError"
            ? "Device storage is full. Remove a download and retry."
            : "Could not save " +
              title(item) +
              ". Check your connection and available storage, then retry.",
      );
    } finally {
      abort.abort();
      controller.current = null;
      setTask(null);
    }
  }
  const [remove, setRemove] = useState<string>();
  const [deleteList, setDeleteList] = useState(false);
  const [creating, create] = useState(false);
  const availableSize =
    size?.key === key && size.bytes ? formatSize(size.bytes) : "";
  return (
    <div className={"page " + css.library}>
      <h1>Quran audio</h1>
      <div className={css.grid}>
        <div>
          <section className={css.player} aria-label="Surah player">
            <div className={css.top}>
              <Headphones size={18} />{" "}
              {recording?.url
                ? "On this device"
                : queued
                  ? list.name
                  : "Full surah"}
            </div>
            <div className={css.title}>
              <span dir="rtl" lang="ar">
                {chapterCatalog[chapter - 1].arabic}
              </span>
              <h2>{title(track)}</h2>
            </div>
            <div className={css.fields}>
              <label>
                Surah
                <select
                  value={chapter}
                  onChange={(e) =>
                    choose({ chapter: Number(e.target.value), voice })
                  }
                >
                  {chapterCatalog.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.id}. {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reciter
                <select
                  value={voice}
                  onChange={(e) =>
                    choose({ chapter, voice: Number(e.target.value) })
                  }
                >
                  {voices.map((v, i) => (
                    <option value={i} key={v.code}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <audio
              aria-label="Surah recording"
              controls
              preload="none"
              ref={player}
              src={recording ? (recording.url ?? stream(track)) : undefined}
              onEnded={advance}
              onPlaying={() => setError("")}
              onError={() =>
                setError(
                  "Audio unavailable. Check your connection or choose another download.",
                )
              }
            />
            {error && (
              <p role="alert">
                {error}{" "}
                <button
                  onClick={() => {
                    player.current?.load();
                    play();
                  }}
                >
                  Retry
                </button>
              </p>
            )}
            {queued && current >= 0 && (
              <div className={css.row}>
                <button
                  aria-label="Previous track"
                  disabled={!current}
                  onClick={() => choose(list.tracks[current - 1], true, true)}
                >
                  <SkipBack size={18} />
                </button>
                <span>
                  {current + 1} / {list.tracks.length}
                </span>
                <button
                  aria-label="Next track"
                  disabled={current === list.tracks.length - 1 && !repeat}
                  onClick={advance}
                >
                  <SkipForward size={18} />
                </button>
              </div>
            )}
            <div className={css.actions}>
              <button
                disabled={current >= 0}
                onClick={() => {
                  edit([...list.tracks, track]);
                  tell(title(track) + " added to " + list.name + ".");
                }}
              >
                {current >= 0 ? <Check size={17} /> : <Plus size={17} />}
                {current >= 0 ? "In playlist" : "Add to playlist"}
              </button>
              <button
                onClick={() => get([track])}
                disabled={!!downloaded || !!task || storageError}
              >
                {downloaded ? <Check size={16} /> : <Download size={16} />}
                {downloaded ? "Saved" : "Download " + availableSize}
              </button>
            </div>
            {task && (
              <div role="status">
                <p>
                  {task.step}
                  {title(task.track)} ·{" "}
                  {task.received
                    ? formatSize(task.received)
                    : "Preparing download…"}
                </p>
                <progress
                  value={task.total ? task.received : undefined}
                  max={task.total || 1}
                />
                <button onClick={() => controller.current?.abort()}>
                  Cancel download
                </button>
              </div>
            )}
            <div className={css.row}>
              <a href={"/read?bookmark=" + chapter + ":1"}>Read surah</a>
              <a href={"/studio?chapter=" + chapter + "&verse=1"}>
                Follow in Studio
              </a>
            </div>
          </section>
          <div className={css.notice} role="status">
            {status}
          </div>
          {warning && <p role="alert">{warning}</p>}
        </div>
        <div>
          <section className={css.panel} aria-label="Playlists">
            <div className={css.row}>
              <h2>Playlists</h2>
              <button
                aria-expanded={creating}
                onClick={() => create(!creating)}
              >
                <Plus size={17} />
                New
              </button>
            </div>
            {creating && (
              <form
                className={css.row}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    !name.trim() ||
                    lists.some(
                      (l) => l.name.toLowerCase() === name.trim().toLowerCase(),
                    )
                  ) {
                    tell("Choose a unique playlist name.");
                    return;
                  }
                  save([...lists, { name: name.trim(), tracks: [] }]);
                  select(lists.length);
                  setName("");
                  create(false);
                  queue(false);
                  setDeleteList(false);
                  tell("");
                }}
              >
                <input
                  required
                  maxLength={45}
                  placeholder="Playlist name"
                  aria-label="Playlist name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button>Create</button>
              </form>
            )}
            <div className={css.row}>
              <select
                aria-label="Current playlist"
                value={index}
                onChange={(e) => {
                  select(Number(e.target.value));
                  tell("");
                  queue(false);
                  setDeleteList(false);
                }}
              >
                {lists.map((l, i) => (
                  <option key={l.name} value={i}>
                    {l.name} ({l.tracks.length})
                  </option>
                ))}
              </select>
              <button
                aria-label="Delete playlist"
                onClick={() => setDeleteList(true)}
              >
                <Trash2 size={17} />
              </button>
            </div>
            {deleteList && (
              <div className={css.row}>
                Delete {list.name}?{" "}
                <button
                  onClick={() => {
                    const next = lists.filter((_, i) => i !== index);
                    save(
                      next.length
                        ? next
                        : [{ name: "My playlist", tracks: [] }],
                    );
                    select(0);
                    tell("Playlist deleted. Downloads kept.");
                    setDeleteList(false);
                    queue(false);
                  }}
                >
                  Delete
                </button>
                <button onClick={() => setDeleteList(false)}>Keep</button>
              </div>
            )}
            {list.tracks.length ? (
              <>
                <div className={css.row}>
                  <button
                    className={css.primary}
                    onClick={() => choose(list.tracks[0], true, true)}
                  >
                    <Play size={16} />
                    Play all
                  </button>
                  <button
                    aria-pressed={repeat}
                    onClick={() => setRepeat(!repeat)}
                  >
                    Repeat {repeat ? "on" : "off"}
                  </button>
                </div>
                <button
                  className={css.saveList}
                  disabled={!!task || storageError || !remaining.length}
                  onClick={() => {
                    if (
                      remaining.length > 1 &&
                      !window.confirm(
                        "Save " +
                          remaining.length +
                          " recordings on this device? Large surahs can use substantial mobile data. Keep Audio open until finished.",
                      )
                    )
                      return;
                    void get(remaining);
                  }}
                >
                  {remaining.length ? (
                    <>
                      <Download size={16} />
                      Download playlist ({remaining.length} left)
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      Playlist saved offline
                    </>
                  )}
                </button>
                {task && (
                  <small>
                    Saving {task.step}
                    {title(task.track)}. Keep Audio open until finished.
                  </small>
                )}
                <ol>
                  {list.tracks.map((t, i) => (
                    <li className={css.entry} key={trackKey(t)}>
                      <button
                        aria-current={current === i ? "true" : undefined}
                        onClick={() => choose(t, true, true)}
                      >
                        <Play size={15} />
                        <span>
                          {title(t)}
                          <small>
                            {voices[t.voice].name}
                            {saved.some((d) => d.key === trackKey(t))
                              ? " · Saved"
                              : ""}
                          </small>
                        </span>
                      </button>
                      <div className={css.group}>
                        <button
                          aria-label={"Move " + title(t) + " up"}
                          disabled={!i}
                          onClick={() => move(i, -1)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          aria-label={"Move " + title(t) + " down"}
                          disabled={i === list.tracks.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                        <button
                          aria-label={"Remove " + title(t) + " from playlist"}
                          onClick={() =>
                            edit(list.tracks.filter((_, j) => j !== i))
                          }
                        >
                          <X size={17} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p>
                Choose a surah and reciter, then tap Add to playlist. You can
                mix reciters in one list.
              </p>
            )}
          </section>
          <section className={css.panel} aria-label="Offline downloads">
            <div className={css.row}>
              <h2>Downloads</h2>
              <small>
                {formatSize(saved.reduce((n, d) => n + d.bytes, 0))} audio
              </small>
            </div>
            <p>
              Each surah includes audio, Arabic text and both translations.
              Playlists and downloads stay in this browser.
            </p>
            {storageError ? (
              <p role="alert">
                Device storage unavailable. Try a regular browser window.
              </p>
            ) : !installed ? (
              <p>
                Offline reopening isn't ready. Use the production site over
                HTTPS in a browser with storage enabled.
              </p>
            ) : (
              <small>
                Offline reader ready · Save each recording you need.
              </small>
            )}
            <ul>
              {saved.map((t) => (
                <li key={t.key} className={css.entry}>
                  <button onClick={() => choose(t, true)}>
                    <Play size={15} />
                    <span>
                      {title(t)}
                      <small>
                        {voices[t.voice].name} · {formatSize(t.bytes)}
                      </small>
                    </span>
                  </button>
                  {remove === t.key ? (
                    <div className={css.group}>
                      <button
                        onClick={async () => {
                          try {
                            await storeTrack(t);
                            await updateDownloads();
                            if (t.key === key) {
                              player.current?.pause();
                              refresh((n) => n + 1);
                            }
                            tell("Download removed.");
                          } catch {
                            tell("Could not remove download.");
                          }
                          setRemove(undefined);
                        }}
                      >
                        Remove
                      </button>
                      <button onClick={() => setRemove(undefined)}>Keep</button>
                    </div>
                  ) : (
                    <button
                      aria-label={
                        "Delete download " +
                        title(t) +
                        " " +
                        voices[t.voice].name
                      }
                      onClick={() => setRemove(t.key)}
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <small>
        Recitations and timing data from MP3Quran. Downloads can be cleared by
        your browser when space runs low.
      </small>
    </div>
  );
}
