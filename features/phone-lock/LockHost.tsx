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
import { useSaved } from "../useSaved";
import { usePrayer } from "../prayer-times/Prayer";
import { usePosition } from "../reader/usePosition";
import { useJournal } from "../goals/useJournal";
import { mark } from "../goals/model";
import {
  getAndroidBridge,
  installNativeSpeechDispatcher,
  readAndroidPermissions,
  syncAndroidSchedules,
  type AndroidPermissions,
} from "./bridge";
import {
  DEFAULT_PHONE_LOCK,
  matchLockTrigger,
  nextLockSchedule,
  normalizePhoneLock,
  toAndroidAlarmPayload,
  type AyahRef,
  type NextLockSummary,
  type PhoneLockSettings,
  type PrayerTimesMap,
} from "./model";
import { LockScreen } from "./LockScreen";

type ActiveLock = {
  reason: string;
  isPreview: boolean;
};

type PhoneLockContextValue = {
  settings: PhoneLockSettings;
  save: (next: PhoneLockSettings) => void;
  active: ActiveLock | null;
  nextLock: NextLockSummary | null;
  prayerTimes: PrayerTimesMap;
  position: AyahRef;
  isAndroid: boolean;
  permissions: AndroidPermissions | null;
  refreshPermissions: () => void;
  startPreviewLock: (reason?: string) => void;
  startActiveLock: (reason?: string) => void;
  exitPreviewLock: () => void;
};

const PhoneLockContext = createContext<PhoneLockContextValue>({
  settings: DEFAULT_PHONE_LOCK,
  save: () => {},
  active: null,
  nextLock: null,
  prayerTimes: {},
  position: { chapter: 1, verse: 1 },
  isAndroid: false,
  permissions: null,
  refreshPermissions: () => {},
  startPreviewLock: () => {},
  startActiveLock: () => {},
  exitPreviewLock: () => {},
});

export const usePhoneLock = () => useContext(PhoneLockContext);

const firedLocks = new Set<string>();
function claimLockTrigger(key: string): boolean {
  if (firedLocks.has(key)) return false;
  try {
    const storageKey = "myMuslim:phoneLockFired:" + key;
    if (localStorage.getItem(storageKey)) return false;
    localStorage.setItem(storageKey, "1");
  } catch {
    /* fallback to in-memory dedupe */
  }
  firedLocks.add(key);
  return true;
}

export function LockHost({ children }: { children: ReactNode }) {
  const [raw, saveRaw] = useSaved<PhoneLockSettings>(
    "phoneLock",
    DEFAULT_PHONE_LOCK,
  );
  const settings = useMemo(() => normalizePhoneLock(raw), [raw]);
  const prayer = usePrayer();
  const { position, save: savePosition } = usePosition();
  const { update: updateJournal } = useJournal();

  const [active, setActive] = useState<ActiveLock | null>(null);
  const [tick, setTick] = useState(0);
  const [isAndroid, setIsAndroid] = useState(false);
  const [permissions, setPermissions] = useState<AndroidPermissions | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const prayerTimes = useMemo<PrayerTimesMap>(() => {
    const t = prayer.today?.times;
    if (!t || t.length < 6) return {};
    return {
      subuh: t[0],
      zohor: t[2],
      asar: t[3],
      maghrib: t[4],
      isyak: t[5],
    };
  }, [prayer.today]);

  const refreshPermissions = useCallback(() => {
    const bridge = getAndroidBridge();
    setIsAndroid(Boolean(bridge));
    setPermissions(readAndroidPermissions());
  }, []);

  useEffect(() => {
    installNativeSpeechDispatcher();
    refreshPermissions();
    const onFocus = () => refreshPermissions();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refreshPermissions]);

  // Sync schedules into Android native AlarmManager whenever settings or prayer times change
  useEffect(() => {
    const alarms = toAndroidAlarmPayload(settings, prayerTimes);
    syncAndroidSchedules(alarms, settings.emergencyNumber);
  }, [settings, prayerTimes]);

  // Trigger lock immediately when opened via Android LockActivity (/lock?active=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("active") === "1") {
      const reason = params.get("reason") || "Scheduled Quran Lock";
      setActive({ reason, isPreview: false });
    }
  }, []);

  // Foreground scheduler check (runs every 15s for web/PWA testing & active sessions)
  useEffect(() => {
    const check = () => {
      setTick((n) => n + 1);
      if (activeRef.current) return;
      const match = matchLockTrigger(settings, new Date(), prayerTimes);
      if (match && claimLockTrigger(match.triggerKey)) {
        const bridge = getAndroidBridge();
        if (bridge?.startLockNow) {
          try {
            bridge.startLockNow(match.label);
            return;
          } catch {
            /* fall back to web overlay */
          }
        }
        setActive({ reason: match.label, isPreview: false });
      }
    };
    check();
    const id = window.setInterval(check, 15000);
    return () => window.clearInterval(id);
  }, [settings, prayerTimes]);

  const nextLock = useMemo(() => {
    void tick;
    return nextLockSchedule(settings, new Date(), prayerTimes);
  }, [settings, prayerTimes, tick]);

  const save = useCallback(
    (next: PhoneLockSettings) => {
      saveRaw(normalizePhoneLock(next));
    },
    [saveRaw],
  );

  const startPreviewLock = useCallback((reason = "Recitation Lock Preview") => {
    setActive({ reason, isPreview: true });
  }, []);

  const startActiveLock = useCallback((reason = "Quran Focus Lock") => {
    const bridge = getAndroidBridge();
    if (bridge?.startLockNow) {
      try {
        bridge.startLockNow(reason);
        return;
      } catch {
        /* fall back to web overlay */
      }
    }
    setActive({ reason, isPreview: false });
  }, []);

  const exitPreviewLock = useCallback(() => {
    setActive(null);
  }, []);

  const handleCompleteUnlock = useCallback(
    ({
      recitedKeys,
      nextPosition,
    }: {
      recitedKeys: string[];
      nextPosition: AyahRef | null;
    }) => {
      if (recitedKeys.length) {
        updateJournal((j) => mark(j, "read", recitedKeys));
      }
      if (nextPosition) {
        savePosition(nextPosition);
      }
      setActive(null);
      try {
        getAndroidBridge()?.unlockPhone?.();
      } catch {
        /* ignore on non-Android browsers */
      }
    },
    [savePosition, updateJournal],
  );

  const currentPos = position ?? { chapter: 1, verse: 1 };

  return (
    <PhoneLockContext.Provider
      value={{
        settings,
        save,
        active,
        nextLock,
        prayerTimes,
        position: currentPos,
        isAndroid,
        permissions,
        refreshPermissions,
        startPreviewLock,
        startActiveLock,
        exitPreviewLock,
      }}
    >
      {children}
      {active && (
        <LockScreen
          settings={settings}
          position={currentPos}
          reason={active.reason}
          isPreview={active.isPreview}
          onCompleteUnlock={handleCompleteUnlock}
          onExitPreview={exitPreviewLock}
        />
      )}
    </PhoneLockContext.Provider>
  );
}
