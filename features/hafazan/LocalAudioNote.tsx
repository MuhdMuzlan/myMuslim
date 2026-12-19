"use client";

import { Mic, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { claimAudioFocus, onAudioFocus } from "@/features/voice/audioFocus";
import s from "./Hafazan.module.css";

export function LocalAudioNote({
  reference,
  onCaptureChange,
  onComplete,
}: {
  reference: string;
  onCaptureChange: (active: boolean) => void;
  onComplete: () => void;
}) {
  const [status, setStatus] = useState<"ready" | "recording">("ready");
  const [notice, setNotice] = useState("");
  const [url, setUrl] = useState("");
  const mountedRef = useRef(true);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const urlRef = useRef("");

  const stop = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state === "recording") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }, []);

  useEffect(() => onAudioFocus("voice", stop), [stop]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      recorderRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  function discard() {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = "";
    setUrl("");
  }

  async function start() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setNotice("Recording needs a supported browser over HTTPS.");
      return;
    }
    claimAudioFocus("voice");
    setNotice("");
    onCaptureChange(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      discard();
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        recorderRef.current = null;
        if (!mountedRef.current) return;
        setStatus("ready");
        onCaptureChange(false);
        if (chunks.length) {
          urlRef.current = URL.createObjectURL(
            new Blob(chunks, { type: recorder.mimeType || "audio/webm" }),
          );
          setUrl(urlRef.current);
          onComplete();
          setNotice("Saved locally for playback.");
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setStatus("recording");
    } catch {
      if (!mountedRef.current) return;
      onCaptureChange(false);
      setNotice("Microphone permission was denied.");
    }
  }

  return (
    <div className={s.row} style={{ marginTop: 8 }}>
      {status === "recording" ? (
        <button type="button" onClick={stop}>
          <Square size={15} aria-hidden="true" /> Stop recording
        </button>
      ) : (
        <button type="button" onClick={() => void start()}>
          <Mic size={15} aria-hidden="true" /> Record {reference}
        </button>
      )}
      {url && (
        <>
          <audio controls src={url} />
          <button type="button" onClick={discard} aria-label="Delete recording">
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </>
      )}
      {notice && <small role="status">{notice}</small>}
    </div>
  );
}
