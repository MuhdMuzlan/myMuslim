"use client";

import { recordings, type AdzanSound } from "./model";
export type PlayOutcome = "playing" | "chime" | "blocked" | "error";

export class AdzanPlayer {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private chimeTimer: number | null = null;
  private ramp?: number;
  private blobUrl?: string;
  private gen = 0;

  stop() {
    this.gen += 1;
    window.clearInterval(this.ramp);
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
    this.blobUrl = undefined;
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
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
        this.ctx = ctx;
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise((resolve) => window.setTimeout(resolve, 1800)),
        ]);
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
        gain.gain.exponentialRampToValueAtTime(
          gainLevel,
          now + i * 0.45 + 0.04,
        );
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
    saved: Blob | undefined,
    gradual: boolean,
    onFailure: () => void,
  ): Promise<PlayOutcome> {
    this.stop();
    const generation = this.gen;
    if (sound === "silent") return "error";
    if (sound === "chime") return this.playChime(volume, onEnd, generation);
    const el = this.audio ?? new Audio();
    this.audio = el;
    el.preload = "none";
    el.volume = gradual ? volume * 0.2 : volume;
    if (saved) this.blobUrl = URL.createObjectURL(saved);
    el.src = this.blobUrl ?? recordings[sound];
    el.onended = () => {
      if (this.gen === generation) onEnd();
    };
    let timeout: number | undefined;
    try {
      await Promise.race([
        el.play(),
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(() => reject(Error("timeout")), 12000);
        }),
      ]);
      if (generation !== this.gen) return "error";
      el.onerror = () => {
        if (generation === this.gen) onFailure();
      };
      if (gradual) {
        let step = 0;
        this.ramp = window.setInterval(() => {
          if (generation !== this.gen) return;
          el.volume = volume * (0.2 + 0.8 * (++step / 20));
          if (step === 20) window.clearInterval(this.ramp);
        }, 400);
      }
      return "playing";
    } catch (error) {
      if (generation !== this.gen) return "error";
      this.stop();
      if ((error as Error).name === "NotAllowedError") return "blocked";
      return this.playChime(volume, onEnd, this.gen);
    } finally {
      window.clearTimeout(timeout);
    }
  }
}
