"use client";
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import { AudioLibrary as Library } from "./AudioLibrary";
import { claimAudioFocus } from "@/features/voice/audioFocus";
const Target = createContext<(node: HTMLDivElement | null) => void>(() => {});
export function AudioSlot() {
  const ref = useContext(Target);
  return <div ref={ref} />;
}
export function AudioHost({ children }: { children: ReactNode }) {
  const [host, set] = useState<HTMLDivElement | null>(null);
  const [opened, open] = useState(false);
  const attach = useCallback((node: HTMLDivElement | null) => {
    set(node);
    if (node) open(true);
  }, []);
  useEffect(() => {
    function solo(e: Event) {
      if (!(e.target instanceof HTMLAudioElement)) return;
      for (const a of document.querySelectorAll("audio"))
        if (a !== e.target && !a.paused) a.pause();
      if (!e.target.dataset.adzan) claimAudioFocus("reciter");
    }
    document.addEventListener("play", solo, true);
    return () => document.removeEventListener("play", solo, true);
  }, []);
  return (
    <Target.Provider value={attach}>
      {children}
      {opened && <Library host={host} />}
    </Target.Provider>
  );
}
