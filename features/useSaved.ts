"use client";
import { useLayoutEffect, useState } from "react";
import { read, write } from "./account/storage";
import { useAccount } from "./account/Session";
export function useSaved<T>(name: string, initial: T) {
  const key = "myMuslim:" + name;
  const { profile } = useAccount();
  const [data, set] = useState({ key, value: initial });
  useLayoutEffect(() => {
    const update = () => {
      try {
        const raw = read(key);
        set({ key, value: raw === null ? initial : JSON.parse(raw) });
      } catch {
        set({ key, value: initial });
      }
    };
    update();
    const storage = (e: StorageEvent) => {
      if (!profile && e.key === key) update();
    };
    const sync = (e: Event) => {
      if ((e as CustomEvent).detail.key === key) update();
    };
    window.addEventListener("storage", storage);
    window.addEventListener("profile-change", sync);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("profile-change", sync);
    };
  }, [key, profile]);
  function save(value: T) {
    set({ key, value });
    try {
      write(key, JSON.stringify(value));
      if (name === "location")
        window.dispatchEvent(
          new CustomEvent("profile-change", { detail: { key } }),
        );
    } catch {
      window.dispatchEvent(new Event("storage-failed"));
    }
  }
  return [data.key === key ? data.value : initial, save] as const;
}
