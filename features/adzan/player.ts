"use client";

import type { AdzanSound } from "./model";

const ADZAN_SOURCES: Record<Exclude<AdzanSound, "chime">, string> = {
  makkah: "https://cdn.aladhan.com/audio/adhans/a1.mp3",
  madinah: "https://cdn.aladhan.com/audio/adhans/a2.mp3",
};

export type PlayOutcome = "playing" | "chime" | "blocked" | "error";

export class AdzanPlayer {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private chimeTimer: number | null = null;
  private onEndedCb: (() => void) | null = null;
  private gen = 0;

  stop() {
    this.gen += 1;
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private async playChime(
    volume: number,
    onEnd: () => void,
    expectedGen: number,
  ): Promise<PlayOutcome> {
    if (typeof window === "undefined") return "error";
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return "error";

    try {
      const ctx = new Ctor();
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      if (expectedGen !== this.gen) {
        void ctx.close().catch(() => {});
        return "error";
      }
      if (ctx.state !== "running") {
        void ctx.close().catch(() => {});
        return "blocked";
      }

      this.ctx = ctx;
      const notes = [293.66, 440.0, 392.0, 587.33];
      const now = ctx.currentTime + 0.04;
      const gainLevel = Math.max(0.08, Math.min(0.45, volume * 0.35));

      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.45);
        gain.gain.setValueAtTime(0.0001, now + i * 0.45);
        gain.gain.exponentialRampToValueAtTime(gainLevel, now + i * 0.45 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.45 + 1.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.45);
        osc.stop(now + i * 0.45 + 1.15);
      });

      this.chimeTimer = window.setTimeout(() => {
        if (expectedGen !== this.gen) return;
        this.stop();
        onEnd();
      }, 3100);
      return "chime";
    } catch {
      return "blocked";
    }
  }

  async play(
    sound: AdzanSound,
    volume: number,
    onEnd: () => void,
  ): Promise<PlayOutcome> {
    this.stop();
    const myGen = this.gen;
    this.onEndedCb = onEnd;

    if (sound === "chime") {
      return this.playChime(volume, onEnd, myGen);
    }

    if (typeof window === "undefined") return "error";
    const el = this.audio ?? new Audio();
    el.dataset.adzan = "1";
    el.preload = "none";
    el.volume = Math.max(0.1, Math.min(1, volume));
    el.src = ADZAN_SOURCES[sound];
    this.audio = el;

    el.onended = () => {
      if (myGen === this.gen) this.onEndedCb?.();
    };

    try {
      await el.play();
      if (myGen !== this.gen) {
        el.pause();
        return "error";
      }
      return "playing";
    } catch (err) {
      if (myGen !== this.gen) return "error";
      const name = (err as { name?: string })?.name ?? "";
      if (name === "AbortError") return "error";
      if (name === "NotAllowedError") return "blocked";
      // Network/offline/CORS failure: fall back to synthesized chime
      return this.playChime(volume, onEnd, myGen);
    }
  }
}
