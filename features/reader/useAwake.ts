import { useEffect, useState } from "react";
export function useAwake(enabled: boolean) {
  const [failed, set] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let lock: WakeLockSentinel | undefined,
      closed = false;
    async function acquire() {
      if (document.hidden || closed) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (closed) {
          await next.release();
          return;
        }
        lock = next;
        set(false);
        next.addEventListener("release", () => {
          if (!closed && !document.hidden && next === lock) set(true);
        });
      } catch {
        if (!closed) set(true);
      }
    }
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [enabled]);
  return enabled && failed;
}
