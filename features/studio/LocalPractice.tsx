"use client";

import { LockKeyhole, Mic, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "./RecitationStudio.module.css";

type Capture = {
  stream?: MediaStream;
  recorder?: MediaRecorder;
  context?: AudioContext;
  frame?: number;
  timer?: number;
};

function release(capture: Capture) {
  if (capture.frame !== undefined) cancelAnimationFrame(capture.frame);
  if (capture.timer !== undefined) window.clearTimeout(capture.timer);
  capture.stream?.getTracks().forEach((track) => track.stop());
  void capture.context?.close().catch(() => undefined);
}

export function LocalPractice({
  onCaptureChange,
  onComplete,
  reference,
  temporary = false,
}: {
  reference: string;
  temporary?: boolean;
  onCaptureChange: (active: boolean) => void;
  onComplete: () => void;
}) {
  const [status, setStatus] = useState<
    "ready" | "requesting" | "recording" | "finishing"
  >("ready");
  const [notice, setNotice] = useState("");
  const [level, setLevel] = useState(0);
  const [recorded, label] = useState("");
  const [url, setUrl] = useState("");
  const captureRef = useRef<Capture | null>(null);
  const urlRef = useRef("");
  const playbackRef = useRef<HTMLAudioElement>(null);

  useEffect(
    () => () => {
      const capture = captureRef.current;
      captureRef.current = null;
      if (capture) {
        if (capture.recorder && capture.recorder.state !== "inactive")
          capture.recorder.stop();
        release(capture);
      }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  function discard() {
    playbackRef.current?.pause();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = "";
    setUrl("");
  }

  async function start() {
    if (captureRef.current) return;
    if (
      urlRef.current &&
      !confirm("Replace your recording of " + recorded + "?")
    )
      return;
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setNotice("Recording needs a supported browser and a secure connection.");
      return;
    }
    playbackRef.current?.pause();
    const capture: Capture = {};
    captureRef.current = capture;
    setNotice("");
    setStatus("requesting");
    document.querySelectorAll("audio").forEach((a) => a.pause());
    onCaptureChange(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      capture.stream = stream;
      if (captureRef.current !== capture) {
        release(capture);
        return;
      }
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      discard();
      capture.recorder = recorder;

      function finish(message = "") {
        if (captureRef.current !== capture) return;
        captureRef.current = null;
        release(capture);
        setLevel(0);
        setStatus("ready");
        setNotice(message);
        onCaptureChange(false);
      }

      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () =>
        finish("Recording stopped unexpectedly. Try again.");
      recorder.onstop = () => {
        if (captureRef.current !== capture) return;
        if (chunks.length) {
          urlRef.current = URL.createObjectURL(
            new Blob(chunks, { type: recorder.mimeType || chunks[0].type }),
          );
          label(reference);
          setUrl(urlRef.current);
          onComplete();
        }
        finish(
          chunks.length
            ? "Recording ready to play."
            : "No audio was captured. Try a longer recording.",
        );
      };
      recorder.start();
      capture.timer = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 120_000);
      setStatus("recording");

      try {
        const context = new AudioContext();
        capture.context = context;
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(stream).connect(analyser);
        void context.resume().catch(() => undefined);
        const samples = new Uint8Array(analyser.fftSize);
        let nextUpdate = 0;
        const draw = (time: number) => {
          if (captureRef.current !== capture) return;
          if (time >= nextUpdate) {
            analyser.getByteTimeDomainData(samples);
            const rms = Math.sqrt(
              samples.reduce(
                (total, value) => total + ((value - 128) / 128) ** 2,
                0,
              ) / samples.length,
            );
            setLevel(Math.min(1, rms * 5));
            nextUpdate = time + 45;
          }
          capture.frame = requestAnimationFrame(draw);
        };
        capture.frame = requestAnimationFrame(draw);
      } catch {
        // The recording can continue when the optional microphone meter is unavailable.
      }
    } catch (error) {
      if (captureRef.current !== capture) return;
      captureRef.current = null;
      release(capture);
      onCaptureChange(false);
      setStatus("ready");
      setNotice(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Microphone access was denied. Allow it in your browser settings to record."
          : "The microphone could not start. Check your input device and try again.",
      );
    }
  }

  return (
    <section className={styles.practice} aria-labelledby="local-practice-title">
      <div className={styles.practiceHeader}>
        <div>
          <h2 id="local-practice-title">Record & listen back</h2>
          <p>
            <LockKeyhole size={14} aria-hidden="true" /> Recordings stay on this
            device until you{" "}
            {temporary
              ? "move to another ayah or leave practice"
              : "leave Studio"}
            .
          </p>
        </div>
        <button
          id="practice-record"
          type="button"
          className="secondary-button"
          disabled={status === "requesting" || status === "finishing"}
          onClick={() => {
            if (status === "recording") {
              const recorder = captureRef.current?.recorder;
              if (recorder?.state === "recording") {
                setStatus("finishing");
                recorder.stop();
              }
            } else void start();
          }}
        >
          {status === "recording" ? (
            <Square size={18} aria-hidden="true" />
          ) : (
            <Mic size={18} aria-hidden="true" />
          )}
          {status === "recording"
            ? "Stop recording"
            : status === "requesting"
              ? "Opening microphone…"
              : status === "finishing"
                ? "Finishing…"
                : "Record"}
        </button>
      </div>
      {status === "recording" && (
        <div
          className={styles.practiceMeter}
          role="meter"
          aria-label="Microphone level"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(level * 100)}
        >
          <span style={{ transform: `scaleX(${Math.max(0.015, level)})` }} />
        </div>
      )}
      {url && status === "ready" && (
        <div className={styles.recording}>
          <span>Take · {recorded}</span>
          <audio
            ref={playbackRef}
            src={url}
            controls
            aria-label="Your practice recording"
          />
          <button
            type="button"
            className="icon-button"
            aria-label="Delete recording"
            onClick={() => {
              discard();
              setNotice("Recording deleted.");
            }}
          >
            <Trash2 size={19} aria-hidden="true" />
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className={styles.practiceNotice}>
          {notice}
        </p>
      )}
    </section>
  );
}
