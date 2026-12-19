"use client";

export type AudioOwner = "voice" | "adzan" | "reciter";

const EVENT_NAME = "mymuslim:audio-focus";

export function claimAudioFocus(owner: AudioOwner) {
  if (typeof window === "undefined") return;
  if (owner !== "reciter") {
    for (const audio of document.querySelectorAll("audio")) {
      if (!audio.paused) audio.pause();
    }
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { owner } }));
}

export function onAudioFocus(owner: AudioOwner, onYield: () => void) {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => {
    const nextOwner = (event as CustomEvent<{ owner: AudioOwner }>).detail
      ?.owner;
    if (nextOwner && nextOwner !== owner) onYield();
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
