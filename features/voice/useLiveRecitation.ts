"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applySpokenWords,
  createAlignment,
  dedupeOverlap,
  skipCurrentWord,
  tokenizeArabic,
  type AlignmentState,
} from "./align";
import { claimAudioFocus, onAudioFocus } from "./audioFocus";

export type VoiceStatus =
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
  }) => void;
}) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [mode, setMode] = useState<VoiceEngineMode>("browser");
  const [cloudAvailable, setCloudAvailable] = useState(false);
  const [notice, setNotice] = useState("");
  const [state, setState] = useState<AlignmentState>(() =>
    createAlignment(words),
  );

  const committedRef = useRef<AlignmentState>(createAlignment(words));
  const lastTokensRef = useRef<string[]>([]);
  const activeRef = useRef(false);
  const sessionTokenRef = useRef(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const restartsRef = useRef(0);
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
        if (live && data?.cloudAvailable) setCloudAvailable(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Reset alignment cleanly whenever the target ayah changes.
  // Keep recent spoken tokens while actively listening so trailing words from the
  // previous ayah are deduplicated instead of flagged as mistakes on the new ayah.
  useEffect(() => {
    const fresh = createAlignment(words);
    committedRef.current = fresh;
    if (!activeRef.current) lastTokensRef.current = [];
    completedKeyRef.current = "";
    setState(fresh);
  }, [ayahKey, words]);

  const stopResources = useCallback(() => {
    activeRef.current = false;
    sessionTokenRef.current += 1;
    lastTokensRef.current = [];
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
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
    setStatus((prev) => (prev === "listening" ? "idle" : prev));
  }, [stopResources]);

  useEffect(() => () => stopResources(), [stopResources]);

  useEffect(() => onAudioFocus("voice", stop), [stop]);

  const checkCompletion = useCallback((next: AlignmentState) => {
    if (
      next.completed &&
      completedKeyRef.current !== ayahKeyRef.current &&
      next.words.length > 0
    ) {
      completedKeyRef.current = ayahKeyRef.current;
      onCompleteRef.current?.({
        matched: next.matched,
        mistakes: next.mistakes,
        total: next.words.length,
        state: next,
      });
    }
  }, []);

  const feedTranscript = useCallback(
    (finalText: string, interimText = "") => {
      const finalTokens = tokenizeArabic(finalText);
      const interimTokens = tokenizeArabic(interimText);

      let base = committedRef.current;
      if (finalTokens.length) {
        const fresh = dedupeOverlap(lastTokensRef.current, finalTokens);
        if (fresh.length) {
          base = applySpokenWords(base, fresh);
          committedRef.current = base;
          lastTokensRef.current = [...lastTokensRef.current, ...fresh].slice(-8);
        }
      }

      const display = interimTokens.length
        ? applySpokenWords(base, [], dedupeOverlap(lastTokensRef.current, interimTokens))
        : base;

      setState(display);
      // Fire completion only on finalized speech so we never jump ayat mid-utterance.
      checkCompletion(base);
    },
    [checkCompletion],
  );

  const startBrowserEngine = useCallback(() => {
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
    setStatus("listening");

    const launch = () => {
      if (!activeRef.current) return;
      const rec = new Ctor();
      rec.lang = "ar-SA";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        restartsRef.current = 0;
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          const text = item?.[0]?.transcript ?? "";
          if (item?.isFinal) finalChunk += " " + text;
          else interimChunk += " " + text;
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
        setNotice("Voice recognition interrupted (" + code + "). Tap to retry.");
      };

      rec.onend = () => {
        if (!activeRef.current) return;
        restartsRef.current += 1;
        if (restartsRef.current > 6) {
          stopResources();
          setStatus("idle");
          setNotice("Paused after silence. Tap Live Recite to continue.");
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
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStatus("unsupported");
      setNotice("Audio capture needs a supported browser over HTTPS.");
      return;
    }

    claimAudioFocus("voice");
    activeRef.current = true;
    setNotice("");
    setStatus("listening");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (!activeRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const sessionToken = sessionTokenRef.current;
      const uploadSegment = async (blob: Blob, targetKey: string) => {
        if (blob.size < 1000) return;
        const form = new FormData();
        form.append("audio", blob, "chunk.webm");
        form.append(
          "prompt",
          wordsRef.current.map((w) => w.text).join(" "),
        );
        try {
          const response = await fetch("/api/recitation", {
            method: "POST",
            body: form,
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
            setNotice("Sign in to use Cloud voice mode, or switch to Browser mode.");
            return;
          }
          if (response.status === 429) {
            setNotice("Cloud rate limit reached. Wait a moment or switch to Browser mode.");
            return;
          }
          if (!response.ok) {
            setNotice("Cloud transcription unavailable. Switch to Browser mode.");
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
            setNotice("Network error during cloud transcription.");
          }
        }
      };

      const recordSlice = () => {
        if (!activeRef.current || !streamRef.current) return;
        const sliceKey = ayahKeyRef.current;
        const recorder = new MediaRecorder(streamRef.current);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        recorder.onstop = () => {
          if (chunks.length && sessionToken === sessionTokenRef.current) {
            const blob = new Blob(chunks, {
              type: recorder.mimeType || "audio/webm",
            });
            void uploadSegment(blob, sliceKey);
          }
          if (activeRef.current && sessionToken === sessionTokenRef.current) {
            recordSlice();
          }
        };
        recorderRef.current = recorder;
        recorder.start();
        timerRef.current = window.setTimeout(() => {
          if (recorder.state === "recording") recorder.stop();
        }, 3000);
      };

      recordSlice();
    } catch {
      stopResources();
      setStatus("denied");
      setNotice("Microphone access was denied. Allow mic access to recite live.");
    }
  }, [feedTranscript, stopResources]);

  const start = useCallback(() => {
    if (activeRef.current) return;
    if (mode === "cloud" && cloudAvailable) {
      void startCloudEngine();
    } else {
      startBrowserEngine();
    }
  }, [cloudAvailable, mode, startBrowserEngine, startCloudEngine]);

  const reset = useCallback(() => {
    const fresh = createAlignment(wordsRef.current);
    committedRef.current = fresh;
    lastTokensRef.current = [];
    completedKeyRef.current = "";
    setState(fresh);
    setNotice("");
  }, []);

  const skipCurrent = useCallback(() => {
    const next = skipCurrentWord(committedRef.current);
    committedRef.current = next;
    setState(next);
    checkCompletion(next);
  }, [checkCompletion]);

  const changeMode = useCallback(
    (nextMode: VoiceEngineMode) => {
      if (activeRef.current) stop();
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
    skipCurrent,
  };
}
