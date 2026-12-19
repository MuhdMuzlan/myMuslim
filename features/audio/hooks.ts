import { useEffect, useState } from "react";
import { voices } from "./tracks";
import { localAudio } from "./downloads/storage";

export function useVoice() {
  const [voice, set] = useState(0);
  useEffect(() => {
    try {
      const n = Number(localStorage.getItem("myMuslim:reciter"));
      if (Number.isInteger(n) && voices[n]) set(n);
    } catch {}
  }, []);
  function change(index: number) {
    set(index);
    try {
      localStorage.setItem("myMuslim:reciter", String(index));
    } catch {}
  }
  return [voice, change] as const;
}

export function useRecording(chapter: number, voice: number, revision = 0) {
  const id = chapter + "-" + voice + "-" + revision;
  const [state, set] = useState<{ id: string; url?: string }>();
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    localAudio({ chapter, voice }).then((blob) => {
      if (!active) return;
      if (blob) url = URL.createObjectURL(blob);
      set({ id, url });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, chapter, voice]);
  return state?.id === id ? state : undefined;
}
