"use client";
import { useEffect, useState } from "react";
import { useAccount } from "../account/Session";
import { api, read, write } from "../account/storage";
import type { ReadingPosition } from "../reader/ReaderView";
import { checkpoint, parseRef, pinKey, type FamilyScope } from "./position";
import { assignmentLabel } from "./assignment";
import ranges from "./ranges.json";
export function useFamilyPosition(juz: number, at?: string | null) {
  const { profile } = useAccount();
  const [snapshot, set] = useState<{
    juz: number;
    position: ReadingPosition;
    scope: FamilyScope | null;
    status: string;
    unavailable: boolean;
  }>();
  const state = snapshot?.juz === juz ? snapshot : undefined;
  useEffect(() => {
    if (!ranges[juz - 1]) return;
    let current = true;
    let pending = false;
    async function init() {
      if (pending) return;
      pending = true;
      let scope: FamilyScope | null = null,
        unavailable = false;
      if (profile)
        try {
          scope = await api("circle", { action: "read" });
        } catch {
          unavailable = true;
        }
      pending = false;
      if (!current) return;
      let saved = null;
      try {
        saved = checkpoint(juz, scope, read(pinKey(juz)));
      } catch {}
      const assignment = scope?.reserved.find((r) => r.juz === juz);
      const status = unavailable
        ? "Circle unavailable · Session only"
        : assignmentLabel(scope, juz, profile?.id);
      const position =
        parseRef(juz, at) ??
        (assignment?.starting && saved?.assignment !== assignment.assignment
          ? parseRef(juz, assignment.starting)
          : null) ??
        saved ??
        parseRef(juz, assignment?.starting) ??
        ranges[juz - 1].first;
      set((prev) => {
        if (prev?.juz !== juz)
          return { juz, position, scope, status, unavailable };
        if (unavailable) return { ...prev, status, unavailable };
        if (prev.scope?.id !== scope?.id || prev.scope?.cycle !== scope?.cycle)
          return {
            ...prev,
            status: "Circle changed · Reopen from the board",
            unavailable: true,
          };
        return { ...prev, status, scope, unavailable };
      });
    }
    void init();
    if (!profile)
      return () => {
        current = false;
      };
    const sync = () => {
      if (!document.hidden) void init();
    };
    const timer = setInterval(sync, 15000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      current = false;
    };
  }, [juz, profile, at]);
  function save(position: ReadingPosition) {
    if (!state) return false;
    set({ ...state, position });
    if (state.unavailable) return false;
    try {
      write(
        pinKey(juz),
        JSON.stringify({
          ...position,
          circle: state.scope?.id ?? null,
          cycle: state.scope?.cycle ?? 0,
          assignment:
            state.scope?.reserved.find(
              (r) => r.juz === juz && r.reader === profile?.id,
            )?.assignment ?? null,
        }),
      );
      return true;
    } catch {
      return false;
    }
  }
  return { state, save };
}
