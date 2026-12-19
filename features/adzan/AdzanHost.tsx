"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BellRing, Volume2, VolumeX, X } from "lucide-react";
import { useSaved } from "../useSaved";
import { usePrayer } from "../prayer-times/Prayer";
import { useAlerts } from "../notifications/Notifications";
import { claimAudioFocus, onAudioFocus } from "../voice/audioFocus";
import {
  DEFAULT_ADZAN,
  ADZAN_PRAYERS,
  labels,
  quietAt,
  nextReminder,
  validTime,
  type Recording,
  type AdzanSound,
  matchAdzanTrigger,
  normalizeAdzan,
  type AdzanSettings,
} from "./model";
import { savedAudio, setOffline } from "./offline";
import { AdzanPlayer } from "./player";
import s from "./Adzan.module.css";

export type ActiveAdzan = {
  sound: AdzanSound;
  prayer: string;
  time: string;
  area?: string;
  leadMinutes: number;
  isTest?: boolean;
  previewKey?: string;
};

type AdzanContextValue = {
  settings: AdzanSettings;
  save: (next: AdzanSettings) => void;
  active: ActiveAdzan | null;
  playing: boolean;
  autoplayBlocked: boolean;
  mutedToday: boolean;
  testPlay: (sound?: AdzanSound, previewKey?: string) => void;
  resume: () => void;
  next: ReturnType<typeof nextReminder>;
  schedule: string;
  quietNow: boolean;
  offline: Partial<Record<Recording, Blob>>;
  download: (id: Recording, save: boolean) => Promise<void>;
  result: string;
  playActive: () => void;
  stop: () => void;
  dismiss: () => void;
  muteToday: () => void;
};

const AdzanContext = createContext<AdzanContextValue>({
  settings: DEFAULT_ADZAN,
  save: () => {},
  active: null,
  playing: false,
  autoplayBlocked: false,
  mutedToday: false,
  testPlay: () => {},
  resume: () => {},
  next: undefined,
  schedule: "",
  quietNow: false,
  offline: {},
  download: async () => {},
  result: "",
  playActive: () => {},
  stop: () => {},
  dismiss: () => {},
  muteToday: () => {},
});

export const useAdzan = () => useContext(AdzanContext);

const fired = new Set<string>();
function claim(key: string) {
  if (fired.has(key)) return false;
  try {
    const name = "myMuslim:adzanFired:" + key;
    if (localStorage.getItem(name)) return false;
    localStorage.setItem(name, "1");
  } catch {
    /* memory still prevents repeated playback in this tab */
  }
  fired.add(key);
  return true;
}

export function AdzanHost({ children }: { children: ReactNode }) {
  const [raw, saveRaw] = useSaved<AdzanSettings>("adzan", DEFAULT_ADZAN);
  const settings = useMemo(() => normalizeAdzan(raw), [raw]);
  const [mutedDay, setMutedDay] = useSaved<string>("adzanMutedDay", "");
  const prayer = usePrayer();
  const alerts = useAlerts();

  const [active, setActive] = useState<ActiveAdzan | null>(null);
  const [playing, setPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const playerRef = useRef<AdzanPlayer | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [result, report] = useState("");
  const [offline, cache] = useState<Partial<Record<Recording, Blob>>>({});
  const blobs = useRef<Partial<Record<Recording, Blob>>>({});
  const version = useRef(0);
  const generation = useRef(0);
  const autoClose = useRef<number | undefined>(undefined);
  const mutedToday = !!prayer.date && mutedDay === prayer.date;
  const quietNow =
    !!prayer.time &&
    (quietAt(settings.quiet, prayer.time) || alerts.quiet(prayer.time));
  const next = nextReminder(
    settings,
    prayer.days,
    prayer.date,
    prayer.time,
    mutedDay,
    alerts.quiet,
  );
  const schedule = !prayer.place
    ? "Choose a prayer area"
    : prayer.today
      ? prayer.place.area
      : prayer.error
        ? "Timetable unavailable"
        : "Checking prayer times…";

  const refresh = useCallback(async () => {
    const id = ++version.current;
    const [makkah, madinah] = await Promise.all(
      (["makkah", "madinah"] as const).map((key) =>
        savedAudio(key).catch(() => undefined),
      ),
    );
    if (id === version.current) {
      blobs.current = { makkah, madinah };
      cache(blobs.current);
    }
  }, []);
  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  async function download(id: Recording, save: boolean) {
    await setOffline(id, save);
    await refresh();
    if (save && !blobs.current[id]) throw Error();
  }
  const stop = useCallback(() => {
    generation.current++;
    window.clearTimeout(autoClose.current);
    playerRef.current?.stop();
    setPlaying(false);
    setAutoplayBlocked(false);
    setActive(null);
  }, []);
  const muteToday = useCallback(() => {
    stop();
    if (prayer.date) setMutedDay(prayer.date);
  }, [prayer.date, setMutedDay, stop]);
  const startPlayback = useCallback(
    async (item: ActiveAdzan) => {
      stop();
      const token = generation.current;
      setActive(item);
      report("");
      if (item.sound === "silent") {
        report("Banner only · No audio");
        autoClose.current = window.setTimeout(stop, item.isTest ? 4500 : 45000);
        return;
      }
      claimAudioFocus("adzan");
      const player = (playerRef.current ??= new AdzanPlayer());
      const { volume, gradual } = settingsRef.current;
      const saved =
        item.sound === "chime" ? undefined : blobs.current[item.sound];
      const fail = () => {
        if (token !== generation.current) return;
        stop();
        setActive(item);
        report(
          "Adzan interrupted. Check your connection or try the soft chime.",
        );
      };
      setPlaying(true);
      const outcome = await player.play(
        item.sound,
        volume,
        () => {
          if (token === generation.current) stop();
        },
        saved,
        gradual,
        fail,
      );
      if (token !== generation.current) return;
      if (outcome === "blocked") {
        setPlaying(false);
        setAutoplayBlocked(true);
        report("Automatic playback blocked. Tap Play to start audio.");
      } else if (outcome === "error") fail();
      else if (outcome === "chime" && item.sound !== "chime")
        report("Recording unavailable. Playing the offline chime.");
      else if (item.isTest)
        report(
          labels[item.sound] +
            (saved
              ? " · Saved audio"
              : outcome === "chime"
                ? " · Offline"
                : " · Streaming"),
        );
    },
    [stop],
  );

  const playActive = () => {
    if (active) void startPlayback(active);
  };
  const testPlay = (
    sound: AdzanSound = settings.sound,
    previewKey = "default",
  ) => {
    if (
      (playing || active?.isTest) &&
      active?.isTest &&
      (active.previewKey ?? "default") === previewKey
    ) {
      stop();
      report("");
      return;
    }
    void startPlayback({
      prayer: "Preview",
      time: labels[sound],
      leadMinutes: 0,
      sound,
      isTest: true,
      previewKey,
    });
  };
  useEffect(() => onAudioFocus("adzan", stop), [stop]);
  useEffect(
    () => () => {
      generation.current++;
      window.clearTimeout(autoClose.current);
      playerRef.current?.stop();
    },
    [],
  );

  // A notification may be opened long after its scheduled time. Only offer
  // manual playback, and resolve sound/permission from current preferences.
  useEffect(() => {
    if (!prayer.date || alerts.checking) return;
    const url = new URL(location.href);
    if (url.searchParams.get("adzan") !== "1") return;
    const slot = ADZAN_PRAYERS.find(
      (p) => p.label === url.searchParams.get("prayer"),
    );
    const time = url.searchParams.get("time");
    const rawLead = Number(url.searchParams.get("lead"));
    const leadMinutes = rawLead === 5 || rawLead === 10 ? rawLead : 0;
    for (const name of ["adzan", "prayer", "time", "lead"])
      url.searchParams.delete(name);
    history.replaceState(history.state, "", url);
    if (
      !slot ||
      !validTime(time) ||
      !settings.enabled ||
      !settings.prayers[slot.key] ||
      mutedToday ||
      quietNow
    )
      return;
    setActive({
      prayer: slot.label,
      time,
      area: prayer.place?.area,
      leadMinutes,
      sound: settings.sounds[slot.key] ?? settings.sound,
    });
  }, [
    prayer.date,
    prayer.place,
    settings,
    mutedToday,
    quietNow,
    alerts.checking,
  ]);

  useEffect(() => {
    if (
      active &&
      !active.isTest &&
      (mutedToday || quietNow || !settings.enabled)
    )
      stop();
  }, [active, mutedToday, quietNow, settings.enabled, stop]);

  useEffect(() => {
    if (mutedToday || !prayer.date || !prayer.time) return;
    const hit = matchAdzanTrigger(
      settings,
      prayer.days,
      prayer.date,
      prayer.time,
      alerts.failed || alerts.checking ? undefined : alerts.quiet,
    );
    if (!hit) return;
    let valid = true;
    const run = () => {
      if (!valid || !claim(hit.key)) return;
      void startPlayback({
        prayer: hit.prayer,
        time: hit.prayerTime,
        area: prayer.place?.area,
        leadMinutes: hit.leadMinutes,
        sound: settings.sounds[hit.prayerKey] ?? settings.sound,
      });
    };
    if (navigator.locks)
      void navigator.locks.request("adzan-" + hit.key, run).catch(run);
    else run();
    return () => {
      valid = false;
    };
  }, [
    alerts.checking,
    alerts.failed,
    alerts.quiet,
    mutedToday,
    prayer.date,
    prayer.time,
    prayer.days,
    prayer.place,
    settings,
    startPlayback,
  ]);

  function save(next: AdzanSettings) {
    stop();
    report("");
    saveRaw(normalizeAdzan(next));
  }

  return (
    <AdzanContext.Provider
      value={{
        settings,
        save,
        active,
        playing,
        autoplayBlocked,
        mutedToday,
        testPlay,
        playActive,
        stop,
        dismiss: stop,
        resume: () => setMutedDay(""),
        next,
        schedule,
        quietNow,
        offline,
        download,
        result,
        muteToday,
      }}
    >
      {active && (
        <div className={s.banner} role="status" aria-live="polite">
          <div className={s.bannerInner}>
            <div className={s.bannerTitle}>
              <BellRing size={19} aria-hidden="true" />
              <div>
                <strong>
                  {active.isTest
                    ? "Adzan preview"
                    : active.leadMinutes > 0
                      ? `${active.prayer} in ${active.leadMinutes} min`
                      : `Waktu ${active.prayer}`}
                </strong>
                <span>
                  {[active.time, active.area].filter(Boolean).join(" · ")}
                  {!active.isTest && result && <span>{result}</span>}
                </span>
              </div>
            </div>
            <div className={s.bannerActions}>
              {active.sound === "silent" ? null : playing ? (
                <button type="button" className={s.stopBtn} onClick={stop}>
                  <VolumeX size={16} aria-hidden="true" />
                  Stop Adzan
                </button>
              ) : (
                <button
                  type="button"
                  className={s.playBtn}
                  onClick={playActive}
                >
                  <Volume2 size={16} aria-hidden="true" />
                  {autoplayBlocked ? "Tap to play Adzan" : "Play Adzan"}
                </button>
              )}
              {!active.isTest && (
                <button
                  type="button"
                  className={s.ghostBtn}
                  onClick={muteToday}
                >
                  Mute today
                </button>
              )}
              <button
                type="button"
                className={s.closeBtn}
                aria-label="Dismiss Adzan banner"
                onClick={stop}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
      {children}
    </AdzanContext.Provider>
  );
}
