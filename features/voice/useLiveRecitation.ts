"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "@/features/account/Session";
import {
  alignSegment,
  createAlignment,
  retryFromGap,
  skipCurrentWord,
  tokenizeArabic,
  type AlignmentState,
} from "./align";
import { claimAudioFocus, onAudioFocus } from "./audioFocus";
import {
  getAndroidBridge,
  hasNativeSpeechBridge,
  installNativeSpeechDispatcher,
  NATIVE_SPEECH_EVENT,
  type NativeSpeechEvent,
} from "../phone-lock/bridge";

export type VoiceStatus =
  | "starting"
  | "idle"
  | "listening"
  | "unsupported"
  | "denied"
  | "error";

export type VoiceEngineMode = "browser" | "cloud";

type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0?: { transcript?: string };
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};

type SpeechRecognitionErrorLike = {
  error?: string;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useLiveRecitation({
  words,
  ayahKey,
  onComplete,
}: {
  words: { position: number; text: string }[];
  ayahKey: string;
  onComplete?: (summary: {
    matched: number;
    mistakes: number;
    total: number;
    state: AlignmentState;
  }) => string | void;
}) {
  const { profile } = useAccount();
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [mode, setMode] = useState<VoiceEngineMode>("browser");
  const [serverCloud, setServerCloud] = useState(false);
  const cloudAvailable = serverCloud && Boolean(profile);
  const [notice, setNotice] = useState("");
  const [state, setState] = useState<AlignmentState>(() =>
    createAlignment(words),
  );

  const committedRef = useRef<AlignmentState>(createAlignment(words));
  const uploadRef = useRef<AbortController | null>(null);
  const activeRef = useRef(false);
  const nativeSpeechRef = useRef(false);
  const sessionTokenRef = useRef(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const restartsRef = useRef(0);
  const followKey = useRef("");
  const carry = useRef<string[]>([]);
  const completedKeyRef = useRef("");
  const wordsRef = useRef(words);
  const ayahKeyRef = useRef(ayahKey);
  const onCompleteRef = useRef(onComplete);

  wordsRef.current = words;
  ayahKeyRef.current = ayahKey;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let live = true;
    fetch("/api/recitation")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (live && data?.cloudAvailable) setServerCloud(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const stopResources = useCallback(() => {
    setState(committedRef.current);
    activeRef.current = false;
    followKey.current = "";
    carry.current = [];
    sessionTokenRef.current += 1;
    uploadRef.current?.abort();
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (nativeSpeechRef.current) {
      nativeSpeechRef.current = false;
      try {
        getAndroidBridge()?.stopNativeSpeech?.();
      } catch {
        // Ignore stop errors from native bridge
      }
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onstart = null;
      rec.onend = null;
      rec.onerror = null;
      rec.onresult = null;
      try {
        rec.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    stopResources();
    setStatus("idle");
    setNotice("");
  }, [stopResources]);

  useEffect(() => () => stopResources(), [stopResources]);

  useEffect(() => onAudioFocus("voice", stop), [stop]);

  useEffect(() => {
    const pause = () => {
      if (activeRef.current && document.hidden) stop();
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, [stop]);

  const checkCompletion = useCallback(
    (next: AlignmentState) => {
      if (next.needsReview) stop();
      if (
        next.completed &&
        completedKeyRef.current !== ayahKeyRef.current &&
        next.words.length > 0
      ) {
        completedKeyRef.current = ayahKeyRef.current;
        const following = onCompleteRef.current?.({
          matched: next.matched,
          mistakes: next.mistakes,
          total: next.words.length,
          state: next,
        });
        if (following && activeRef.current)
          followKey.current = following;
        else stop();
      }
    },
    [stop],
  );

  const feedTranscript = useCallback(
    (finalText: string, interimText = "") => {
      const finalTokens = tokenizeArabic(finalText);
      const interimTokens = tokenizeArabic(interimText);

      if (followKey.current) {
        carry.current.push(...finalTokens);
        return;
      }
      const { state: base, remaining } = alignSegment(
        committedRef.current,
        finalTokens,
      );
      committedRef.current = base;
      setState(
        interimTokens.length
          ? alignSegment(base, [], interimTokens).state
          : base,
      );
      checkCompletion(base);
      if (followKey.current) carry.current = remaining;
    },
    [checkCompletion],
  );

  useEffect(() => {
    if (!followKey.current || followKey.current !== ayahKey || !words.length)
      stop();
    followKey.current = "";
    const fresh = createAlignment(words);
    committedRef.current = fresh;
    completedKeyRef.current = "";
    setState(fresh);
    const remaining = carry.current;
    carry.current = [];
    if (remaining.length) feedTranscript(remaining.join(" "));
  }, [ayahKey, words, stop, feedTranscript]);

  useEffect(() => {
    installNativeSpeechDispatcher();
    const onNative = (event: Event) => {
      if (!nativeSpeechRef.current || !activeRef.current) return;
      const detail = (event as CustomEvent<NativeSpeechEvent>).detail;
      if (!detail) return;
      if (detail.type === "start") {
        setStatus("listening");
        return;
      }
      if (detail.type === "result") {
        restartsRef.current = 0;
        feedTranscript(detail.finalText ?? "", detail.interimText ?? "");
        return;
      }
      if (detail.type === "error") {
        if (detail.error === "denied") {
          stopResources();
          setStatus("denied");
          setNotice(
            "Microphone permission was blocked. Allow microphone access in Android settings.",
          );
          return;
        }
        if (detail.error === "no-speech") return;
        stopResources();
        setStatus("error");
        setNotice("Voice recognition paused. Check your microphone and retry.");
        return;
      }
      if (detail.type === "end") {
        restartsRef.current += 1;
        if (restartsRef.current > 6) {
          stopResources();
          setStatus("idle");
          setNotice(
            "Paused after silence. Start the microphone again to continue.",
          );
          return;
        }
        timerRef.current = window.setTimeout(() => {
          if (!nativeSpeechRef.current || !activeRef.current) return;
          try {
            getAndroidBridge()?.startNativeSpeech?.("ar-SA");
          } catch {
            stopResources();
            setStatus("error");
            setNotice("Could not restart Android speech recognition.");
          }
        }, 250);
      }
    };
    window.addEventListener(NATIVE_SPEECH_EVENT, onNative);
    return () => window.removeEventListener(NATIVE_SPEECH_EVENT, onNative);
  }, [feedTranscript, stopResources]);

  const startBrowserEngine = useCallback(() => {
    if (hasNativeSpeechBridge()) {
      installNativeSpeechDispatcher();
      claimAudioFocus("voice");
      activeRef.current = true;
      nativeSpeechRef.current = true;
      restartsRef.current = 0;
      setNotice("");
      setStatus("starting");
      try {
        getAndroidBridge()?.startNativeSpeech?.("ar-SA");
      } catch {
        stopResources();
        setStatus("error");
        setNotice("Could not start Android microphone recognition.");
      }
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setStatus("unsupported");
      setNotice(
        cloudAvailable
          ? "Browser speech recognition isn't supported here. Switch to Cloud mode (sign-in required)."
          : "Live voice tracking needs Chrome, Edge, or Safari on this device.",
      );
      return;
    }

    claimAudioFocus("voice");
    activeRef.current = true;
    restartsRef.current = 0;
    setNotice("");
    setStatus("starting");

    const launch = () => {
      if (!activeRef.current) return;
      let rec: SpeechRecognitionLike;
      try {
        rec = new Ctor();
      } catch {
        stopResources();
        setStatus("unsupported");
        setNotice(
          "Speech recognition is unavailable. Continue without the mic.",
        );
        return;
      }
      let finalCount = 0;
      rec.onstart = () => {
        if (recognitionRef.current === rec) setStatus("listening");
      };
      rec.lang = "ar-SA";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        if (recognitionRef.current !== rec) return;
        restartsRef.current = 0;
        let finalChunk = "";
        let interimChunk = "";
        for (let i = finalCount; i < event.results.length; i++) {
          const item = event.results[i];
          const text = item?.[0]?.transcript ?? "";
          if (item?.isFinal) {
            finalChunk += " " + text;
            finalCount = i + 1;
          } else interimChunk += " " + text;
        }
        feedTranscript(finalChunk, interimChunk);
      };

      rec.onerror = (event) => {
        const code = event.error ?? "";
        if (code === "not-allowed" || code === "service-not-allowed") {
          stopResources();
          setStatus("denied");
          setNotice(
            "Microphone permission was blocked. Allow microphone access in your browser settings.",
          );
          return;
        }
        if (code === "no-speech" || code === "aborted") return;
        stopResources();
        setStatus("error");
        setNotice(
          code === "audio-capture"
            ? "No microphone found. Check your input device and retry."
            : code === "network"
              ? "Speech service unavailable. Check your connection and retry."
              : "Voice recognition paused. Check your microphone and retry.",
        );
      };

      rec.onend = () => {
        if (!activeRef.current || recognitionRef.current !== rec) return;
        recognitionRef.current = null;
        restartsRef.current += 1;
        if (restartsRef.current > 6) {
          stopResources();
          setStatus("idle");
          setNotice(
            "Paused after silence. Start the microphone again to continue.",
          );
          return;
        }
        timerRef.current = window.setTimeout(launch, 200);
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        stopResources();
        setStatus("error");
        setNotice("Could not start microphone recognition. Tap to try again.");
      }
    };

    launch();
  }, [cloudAvailable, feedTranscript, stopResources]);

  const startCloudEngine = useCallback(async () => {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setStatus("unsupported");
      setNotice("Audio capture needs a supported browser over HTTPS.");
      return;
    }

    claimAudioFocus("voice");
    activeRef.current = true;
    setNotice("");
    setStatus("starting");

    const sessionToken = sessionTokenRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (!activeRef.current || sessionToken !== sessionTokenRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      setStatus("listening");
      const controller = new AbortController();
      uploadRef.current = controller;
      let pending = Promise.resolve();
      let queued = 0;
      const failCloud = (message: string) => {
        if (sessionToken !== sessionTokenRef.current) return;
        stopResources();
        setStatus("error");
        setNotice(message);
      };
      stream
        .getAudioTracks()[0]
        ?.addEventListener("ended", () =>
          failCloud("Microphone disconnected. Reconnect and retry."),
        );
      const uploadSegment = async (blob: Blob, targetKey: string) => {
        if (
          blob.size < 1000 ||
          sessionToken !== sessionTokenRef.current ||
          targetKey !== ayahKeyRef.current
        )
          return;
        const form = new FormData();
        form.append(
          "audio",
          blob,
          blob.type.includes("mp4") ? "chunk.mp4" : "chunk.webm",
        );
        try {
          const response = await fetch("/api/recitation", {
            method: "POST",
            body: form,
            signal: controller.signal,
          });
          if (
            sessionToken !== sessionTokenRef.current ||
            targetKey !== ayahKeyRef.current
          ) {
            return;
          }
          if (response.status === 401) {
            stopResources();
            setStatus("error");
            setNotice(
              "Sign in to use Cloud voice mode, or switch to Browser mode.",
            );
            return;
          }
          if (response.status === 429) {
            failCloud(
              "Cloud rate limit reached. Wait a moment or switch to Browser mode.",
            );
            return;
          }
          if (!response.ok) {
            failCloud(
              "Cloud transcription unavailable. Switch to Browser mode.",
            );
            return;
          }
          const data = (await response.json()) as { text?: string };
          if (
            data.text &&
            sessionToken === sessionTokenRef.current &&
            targetKey === ayahKeyRef.current
          ) {
            feedTranscript(data.text);
          }
        } catch {
          if (sessionToken === sessionTokenRef.current) {
            failCloud("Network error during cloud transcription.");
          }
        }
      };

      const recordSlice = () => {
        if (!activeRef.current || !streamRef.current) return;
        const sliceKey = ayahKeyRef.current;
        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(streamRef.current);
        } catch {
          failCloud("Audio recording unavailable. Try browser mode.");
          return;
        }
        recorder.onerror = () =>
          failCloud("Recording interrupted. Check your microphone and retry.");
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        recorder.onstop = () => {
          if (chunks.length && sessionToken === sessionTokenRef.current) {
            const blob = new Blob(chunks, {
              type: recorder.mimeType || "audio/webm",
            });
            if (++queued > 4) {
              failCloud("Connection too slow. Retry or use browser mode.");
              return;
            }
            pending = pending
              .then(() => uploadSegment(blob, sliceKey))
              .finally(() => {
                queued--;
              });
          }
          if (activeRef.current && sessionToken === sessionTokenRef.current) {
            recordSlice();
          }
        };
        recorderRef.current = recorder;
        try {
          recorder.start();
        } catch {
          failCloud("Recording unavailable. Try browser mode.");
          return;
        }
        timerRef.current = window.setTimeout(() => {
          if (recorder.state === "recording") recorder.stop();
        }, 3000);
      };

      recordSlice();
    } catch {
      if (sessionToken !== sessionTokenRef.current) return;
      stopResources();
      setStatus("denied");
      setNotice(
        "Microphone access was denied. Allow mic access to recite live.",
      );
    }
  }, [feedTranscript, stopResources]);

  const start = useCallback(() => {
    if (
      activeRef.current ||
      !wordsRef.current.length ||
      committedRef.current.completed ||
      committedRef.current.needsReview
    )
      return;
    if (!window.isSecureContext && !hasNativeSpeechBridge()) {
      setStatus("unsupported");
      setNotice("Open this page over HTTPS to use your microphone.");
      return;
    }
    if (mode === "cloud" && cloudAvailable) {
      void startCloudEngine();
    } else {
      startBrowserEngine();
    }
  }, [cloudAvailable, mode, startBrowserEngine, startCloudEngine]);

  const reset = useCallback(() => {
    stop();
    const fresh = createAlignment(wordsRef.current);
    committedRef.current = fresh;
    completedKeyRef.current = "";
    setState(fresh);
    setNotice("");
  }, [stop]);

  const retry = useCallback(() => {
    stop();
    const next = retryFromGap(committedRef.current);
    committedRef.current = next;
    completedKeyRef.current = "";
    setState(next);
    setNotice("");
    if (next.words.length && !next.completed && !next.needsReview) {
      if (mode === "cloud" && cloudAvailable) void startCloudEngine();
      else startBrowserEngine();
    }
  }, [cloudAvailable, mode, startBrowserEngine, startCloudEngine, stop]);

  const skipCurrent = useCallback(() => {
    const next = skipCurrentWord(committedRef.current);
    committedRef.current = next;
    setState(next);
    checkCompletion(next);
  }, [checkCompletion]);

  const changeMode = useCallback(
    (nextMode: VoiceEngineMode) => {
      stop();
      setMode(nextMode);
      setNotice("");
    },
    [stop],
  );

  return {
    status,
    mode,
    cloudAvailable,
    setMode: changeMode,
    state,
    notice,
    start,
    stop,
    reset,
    retry,
    skipCurrent,
  };
}
