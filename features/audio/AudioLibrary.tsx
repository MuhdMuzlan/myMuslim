"use client";
import Link from "next/link";
import { createPortal } from "react-dom";
import { Pause, Timer, Repeat2 } from "lucide-react";
import { usePlayback } from "./usePlayback";
import { clock } from "./playback";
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
export function AudioLibrary({ host }: { host: HTMLDivElement | null }) {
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
  const [wifi, setWifi] = useState(false);
  useEffect(() => {
    try {
      setWifi(localStorage.getItem("myMuslim:wifiOnly") === "true");
    } catch {}
  }, []);

  function skip(delta: number) {
    if (queued && current >= 0) {
      const next =
        list.tracks[current + delta] ??
        (repeat
          ? list.tracks[delta > 0 ? 0 : list.tracks.length - 1]
          : undefined);
      if (next) choose(next, true, true);
    } else if (chapterCatalog[chapter + delta - 1])
      choose({ chapter: chapter + delta, voice }, true);
  }
  const pb = usePlayback(player, track, play, advance, skip);
  const practiceLabel =
    pb.segment &&
    (pb.segment.verse === pb.segment.last
      ? "Ayah " + pb.segment.verse
      : "Ayat " + pb.segment.verse + "–" + pb.segment.last) +
      " · Play " +
      pb.segment.pass;
  const [each, perAyah] = useState(true);
  const [times, setTimes] = useState(3);
  const [first, from] = useState("1"),
    [last, to] = useState("1");
  const max = chapterCatalog[chapter - 1].verseCount;
  const previous = queued ? current > 0 || repeat : chapter > 1;
  const next = queued
    ? current < list.tracks.length - 1 || repeat
    : chapter < 114;
  const label = pb.playing ? "Pause recitation" : "Play recitation";
  const control = (
    <button
      aria-label={label}
      className={css.play}
      disabled={!recording || pb.preparing}
      onClick={pb.togglePlay}
    >
      {pb.playing ? (
        <Pause size={20} fill="currentColor" />
      ) : (
        <Play size={20} fill="currentColor" />
      )}
    </button>
  );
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
    pb.cancel();
    from("1");
    to("1");
    queue(inList);
    changeVoice(next.voice);
    setChapter(next.chapter);
    if (trackKey(next) === key && recording) {
      if (audio) audio.currentTime = 0;
      if (start) play();
    } else autoplay.current = start;
  }
  function advance() {
    if (!queued || current < 0) {
      if (pb.auto && chapter < 114) skip(1);
      return;
    }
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
    const connection = (
      navigator as Navigator & { connection?: { type?: string } }
    ).connection;
    if (wifi && connection?.type !== "wifi") {
      if (connection?.type && connection.type !== "unknown") {
        tell("Wi-Fi only is on. Connect to Wi-Fi before downloading.");
        return;
      }
      if (
        !confirm(
          "This browser cannot identify your network. Are you connected to Wi-Fi and ready to download?",
        )
      )
        return;
    }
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
        if (
          player.current?.paused &&
          !player.current.currentTime &&
          player.current.src === stream(item)
        )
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
  const library = host && (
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
            <div className={css.transport}>
              <input
                type="range"
                aria-label="Playback position"
                disabled={!pb.duration || !!pb.segment}
                min={0}
                max={pb.duration || 1}
                step=".1"
                value={pb.elapsed}
                onChange={(e) => pb.seek(Number(e.target.value))}
              />
              <div className={css.row}>
                <span>{clock(pb.elapsed)}</span>
                <button
                  aria-label="Previous recording"
                  disabled={!previous}
                  onClick={() => skip(-1)}
                >
                  <SkipBack size={18} />
                </button>
                {control}
                <button
                  aria-label="Next recording"
                  disabled={!next}
                  onClick={() => skip(1)}
                >
                  <SkipForward size={18} />
                </button>
                <span>{clock(pb.duration)}</span>
              </div>
            </div>
            <div className={css.fields}>
              <label>
                Speed
                <select
                  value={pb.speed}
                  onChange={(e) => pb.rate(Number(e.target.value))}
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => (
                    <option key={v} value={v}>
                      {v}×
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <Timer size={14} /> Sleep timer
                <select
                  value={pb.sleep}
                  onChange={(e) => pb.setTimer(Number(e.target.value))}
                >
                  <option value="0">Off</option>
                  <option value="-1">End of surah</option>
                  {[1, 5, 10, 15, 30, 45, 60].map((v) => (
                    <option key={v} value={v}>
                      {v} min
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {pb.sleep > 0 && <p>Stopping in {clock(pb.left)}</p>}
            {!queued && (
              <label className={css.auto}>
                <input
                  type="checkbox"
                  checked={pb.auto}
                  onChange={(e) => pb.toggle(e.target.checked)}
                />{" "}
                Continue to next surah
              </label>
            )}
            <details className={css.practice}>
              <summary>
                <Repeat2 size={16} /> Repeat ayat
              </summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  queue(false);
                  void pb.practise(Number(first), Number(last), times, each);
                }}
              >
                <div className={css.fields}>
                  <label>
                    First ayah
                    <input
                      required
                      type="number"
                      min={1}
                      max={max}
                      value={first}
                      onChange={(e) => {
                        from(e.target.value);
                        if (Number(last) < Number(e.target.value))
                          to(e.target.value);
                      }}
                    />
                  </label>
                  <label>
                    Last ayah
                    <input
                      required
                      type="number"
                      min={Number(first) || 1}
                      max={max}
                      value={last}
                      onChange={(e) => to(e.target.value)}
                    />
                  </label>
                  <label>
                    Plays
                    <select
                      value={times}
                      onChange={(e) => setTimes(Number(e.target.value))}
                    >
                      {[1, 2, 3, 5, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}×
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className={css.row}>
                  <select
                    aria-label="Repeat mode"
                    value={each ? "each" : "range"}
                    onChange={(e) => perAyah(e.target.value === "each")}
                  >
                    <option value="each">Each ayah</option>
                    <option value="range">Whole range</option>
                  </select>
                  <button disabled={!recording || pb.preparing}>
                    {pb.preparing ? "Preparing…" : "Start practice"}
                  </button>
                </div>
              </form>
            </details>
            {(pb.segment || pb.preparing) && (
              <div className={css.row}>
                <span role="status">
                  {pb.segment ? practiceLabel : "Loading timings…"}
                </span>
                <button
                  onClick={() => {
                    player.current?.pause();
                    pb.cancel();
                  }}
                >
                  End practice
                </button>
              </div>
            )}
            {pb.message && <p role="status">{pb.message}</p>}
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
              <p>
                {list.name} · {current + 1} / {list.tracks.length}
              </p>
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
              <Link href={"/read?bookmark=" + chapter + ":1"}>Read surah</Link>
              <Link href={"/read?bookmark=" + chapter + ":1&voice=1"}>
                Live recite
              </Link>
            </div>
          </section>
          <div className={css.notice} role="status">
            {status}
          </div>
          {pb.recent.length > 0 && (
            <section className={css.panel}>
              <h2>Recently played</h2>
              {pb.recent.map((t) => (
                <div className={css.entry} key={trackKey(t)}>
                  <button onClick={() => choose(t, true)}>
                    <Play size={15} />
                    <span>
                      {title(t)}
                      <small>{voices[t.voice].name}</small>
                    </span>
                  </button>
                </div>
              ))}
            </section>
          )}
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
                          " recordings on this device? Large surahs can use substantial mobile data. Keep this tab open until finished.",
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
                    {title(task.track)}. Keep this tab open until finished.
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
            <label className={css.auto}>
              <input
                type="checkbox"
                checked={wifi}
                onChange={(e) => {
                  setWifi(e.target.checked);
                  try {
                    localStorage.setItem(
                      "myMuslim:wifiOnly",
                      String(e.target.checked),
                    );
                  } catch {
                    tell("Preference saved for this visit only.");
                  }
                }}
              />
              Wi-Fi only for downloads
            </label>
            <small>
              If the browser cannot check your connection, you’ll be asked to
              confirm Wi-Fi.{" "}
            </small>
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
                              pb.stop();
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
  return (
    <>
      <audio
        aria-label="Surah recording"
        {...pb.events}
        preload="none"
        ref={player}
        src={recording ? (recording.url ?? stream(track)) : undefined}
        onPlaying={() => {
          pb.events.onPlaying();
          setError("");
        }}
        onError={() =>
          setError(
            "Audio unavailable. Check your connection or choose another download.",
          )
        }
      />

      {host ? (
        createPortal(library, host)
      ) : pb.active ? (
        <aside className={css.mini} aria-label="Now playing">
          <Link href="/audio">
            <strong>{title(track)}</strong>
            <small>
              {error ||
                pb.message ||
                (pb.segment ? practiceLabel : voices[voice].name)}{" "}
              · {clock(pb.elapsed)}
              {pb.sleep > 0 ? " · Sleep " + clock(pb.left) : ""}
            </small>
          </Link>
          {control}
          <button
            aria-label="Next recording"
            disabled={!next}
            onClick={() => skip(1)}
          >
            <SkipForward size={18} />
          </button>
          <button
            aria-label="Close player"
            onClick={() => {
              autoplay.current = false;
              pb.stop();
            }}
          >
            <X size={18} />
          </button>
        </aside>
      ) : task ? (
        <Link href="/audio" className={css.mini}>
          Saving {title(task.track)} · View downloads
        </Link>
      ) : null}
    </>
  );
}
