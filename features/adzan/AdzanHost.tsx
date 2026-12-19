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
  matchAdzanTrigger,
  normalizeAdzan,
  type AdzanSettings,
} from "./model";
import { AdzanPlayer } from "./player";
import s from "./Adzan.module.css";

export type ActiveAdzan = {
  prayer: string;
  time: string;
  area?: string;
  leadMinutes: number;
  isTest?: boolean;
};

type AdzanContextValue = {
  settings: AdzanSettings;
  save: (next: AdzanSettings) => void;
  active: ActiveAdzan | null;
  playing: boolean;
  autoplayBlocked: boolean;
  mutedToday: boolean;
  testPlay: () => void;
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
  playActive: () => {},
  stop: () => {},
  dismiss: () => {},
  muteToday: () => {},
});

export const useAdzan = () => useContext(AdzanContext);

function isFired(key: string) {
  try {
    return localStorage.getItem("myMuslim:adzanFired:" + key) === "1";
  } catch {
    return false;
  }
}

function markFired(key: string) {
  try {
    localStorage.setItem("myMuslim:adzanFired:" + key, "1");
  } catch {
    // Ignore storage quota errors
  }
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

  const getPlayer = () => {
    if (!playerRef.current) playerRef.current = new AdzanPlayer();
    return playerRef.current;
  };

  const stop = useCallback(() => {
    playerRef.current?.stop();
    setPlaying(false);
    setAutoplayBlocked(false);
  }, []);

  const dismiss = useCallback(() => {
    stop();
    setActive(null);
  }, [stop]);

  const muteToday = useCallback(() => {
    stop();
    setActive(null);
    if (prayer.date) setMutedDay(prayer.date);
  }, [prayer.date, setMutedDay, stop]);

  const startPlayback = useCallback(async () => {
    claimAudioFocus("adzan");
    setAutoplayBlocked(false);
    setPlaying(true);
    const outcome = await getPlayer().play(
      settingsRef.current.sound,
      settingsRef.current.volume,
      () => setPlaying(false),
    );
    if (outcome === "blocked") {
      setPlaying(false);
      setAutoplayBlocked(true);
    } else if (outcome === "error") {
      setPlaying(false);
    }
  }, []);

  const playActive = useCallback(() => {
    void startPlayback();
  }, [startPlayback]);

  const testPlay = useCallback(() => {
    if (playing) {
      stop();
      return;
    }
    setActive({
      prayer: prayer.next?.name ?? "Adzan",
      time: prayer.next?.at ?? prayer.time ?? "",
      area: prayer.place?.area,
      leadMinutes: 0,
      isTest: true,
    });
    void startPlayback();
  }, [playing, prayer.next, prayer.place?.area, prayer.time, startPlayback, stop]);

  // Yield Adzan playback if user starts Live Voice Tracking or reciter audio
  useEffect(() => onAudioFocus("adzan", stop), [stop]);
  useEffect(() => () => playerRef.current?.stop(), []);

  // Handle Web Push click-through: /?adzan=1&prayer=Asar&time=16:33#prayer
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("adzan") !== "1") return;
    const prayerName = url.searchParams.get("prayer") || prayer.next?.name || "Prayer time";
    const prayerTime = url.searchParams.get("time") || "";
    const lead = Number(url.searchParams.get("lead") || "0");
    url.searchParams.delete("adzan");
    url.searchParams.delete("prayer");
    url.searchParams.delete("time");
    url.searchParams.delete("lead");
    window.history.replaceState(window.history.state, "", url);

    setActive({
      prayer: prayerName,
      time: prayerTime,
      area: prayer.place?.area,
      leadMinutes: Number.isFinite(lead) ? lead : 0,
    });
    void startPlayback();
  }, [prayer.next?.name, prayer.place?.area, startPlayback]);

  const mutedToday = Boolean(prayer.date && mutedDay === prayer.date);

  // Scheduled in-app trigger check
  useEffect(() => {
    if (mutedToday || !prayer.date || !prayer.time || !prayer.days.length) return;
    const hit = matchAdzanTrigger(
      settings,
      prayer.days,
      prayer.date,
      prayer.time,
      alerts.quiet,
    );
    if (!hit || isFired(hit.key)) return;
    markFired(hit.key);
    setActive({
      prayer: hit.prayer,
      time: hit.prayerTime,
      area: prayer.place?.area,
      leadMinutes: hit.leadMinutes,
    });
    void startPlayback();
  }, [
    alerts.quiet,
    mutedToday,
    prayer.date,
    prayer.days,
    prayer.place?.area,
    prayer.time,
    settings,
    startPlayback,
  ]);

  const save = useCallback(
    (next: AdzanSettings) => saveRaw(normalizeAdzan(next)),
    [saveRaw],
  );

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
        dismiss,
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
                </span>
              </div>
            </div>
            <div className={s.bannerActions}>
              {playing ? (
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
                <button type="button" className={s.ghostBtn} onClick={muteToday}>
                  Mute today
                </button>
              )}
              <button
                type="button"
                className={s.closeBtn}
                aria-label="Dismiss Adzan banner"
                onClick={dismiss}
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
