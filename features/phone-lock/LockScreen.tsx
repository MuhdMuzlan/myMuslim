"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Lock, PhoneCall, Unlock, WifiOff } from "lucide-react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { defaultChapter, loadArabic, type Verse } from "@/lib/quran";
import { pageOf } from "@/features/mushaf/pages";
import { LiveAyahLine } from "@/features/voice/LiveAyahLine";
import { VoiceBar } from "@/features/voice/VoiceBar";
import { useLiveRecitation } from "@/features/voice/useLiveRecitation";
import {
  getAndroidBridge,
  triggerEmergencyCall,
} from "./bridge";
import {
  nextPositionAfterPassage,
  resolveLockPassage,
  type AyahRef,
  type PhoneLockSettings,
} from "./model";
import s from "./PhoneLock.module.css";

type LoadedAyah = {
  chapter: number;
  verse: number;
  surahName: string;
  page: number;
  words: { position: number; text: string }[];
  translation: string;
};

export function LockScreen({
  settings,
  position,
  reason,
  isPreview,
  onCompleteUnlock,
  onExitPreview,
}: {
  settings: PhoneLockSettings;
  position: AyahRef;
  reason: string;
  isPreview: boolean;
  onCompleteUnlock: (result: {
    recitedKeys: string[];
    nextPosition: AyahRef | null;
  }) => void;
  onExitPreview?: () => void;
}) {
  const passage = useMemo(
    () => resolveLockPassage(settings.target, position),
    [settings.target, position],
  );
  const [ayahs, setAyahs] = useState<LoadedAyah[] | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [index, setIndex] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [callNotice, setCallNotice] = useState("");
  const unlockedRef = useRef(false);
  const isAndroid = Boolean(getAndroidBridge());

  useEffect(() => {
    const controller = new AbortController();
    let live = true;

    async function loadPassage() {
      const chaptersNeeded = Array.from(
        new Set(passage.refs.map((r) => r.chapter)),
      );
      try {
        const loadedChapters = new Map<number, Map<number, Verse>>();
        for (const ch of chaptersNeeded) {
          const data = await loadArabic(ch, controller.signal);
          const byNum = new Map<number, Verse>();
          for (const v of data.verses) byNum.set(v.number, v);
          loadedChapters.set(ch, byNum);
        }
        if (!live) return;
        const items: LoadedAyah[] = [];
        for (const ref of passage.refs) {
          const v = loadedChapters.get(ref.chapter)?.get(ref.verse);
          if (!v) continue;
          const summary = chapterCatalog[ref.chapter - 1];
          items.push({
            chapter: ref.chapter,
            verse: ref.verse,
            surahName: summary?.name ?? `Surah ${ref.chapter}`,
            page: pageOf(ref.chapter, ref.verse),
            words: v.words,
            translation: v.translation,
          });
        }
        if (items.length) {
          setAyahs(items);
          setOfflineFallback(false);
          return;
        }
        throw new Error("Empty passage");
      } catch {
        if (!live) return;
        const count = Math.min(
          defaultChapter.verses.length,
          Math.max(1, passage.refs.length),
        );
        const fallbackItems: LoadedAyah[] = defaultChapter.verses
          .slice(0, count)
          .map((v) => ({
            chapter: 1,
            verse: v.number,
            surahName: defaultChapter.name,
            page: 1,
            words: v.words,
            translation: v.translation,
          }));
        setAyahs(fallbackItems);
        setOfflineFallback(true);
      }
    }

    setIndex(0);
    setUnlocked(false);
    unlockedRef.current = false;
    void loadPassage();
    return () => {
      live = false;
      controller.abort();
    };
  }, [passage.refs]);

  const current = ayahs?.[index];
  const ayahKey = current ? `${current.chapter}:${current.verse}` : "";
  const words = useMemo(() => current?.words ?? [], [current]);

  const finishUnlock = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    setUnlocked(true);
    const items = ayahs ?? [];
    const recitedKeys = items.map((a) => `${a.chapter}:${a.verse}`);
    const shouldAdvance =
      !offlineFallback && settings.target.source === "progress" && items.length > 0;
    const nextPos = shouldAdvance
      ? nextPositionAfterPassage(
          items.map((a) => ({ chapter: a.chapter, verse: a.verse })),
        )
      : null;

    window.setTimeout(() => {
      onCompleteUnlock({ recitedKeys, nextPosition: nextPos });
    }, 900);
  }, [ayahs, offlineFallback, onCompleteUnlock, settings.target.source]);

  const voice = useLiveRecitation({
    words,
    ayahKey,
    onComplete: () => {
      if (!ayahs) return;
      if (index + 1 < ayahs.length) {
        const nextItem = ayahs[index + 1];
        setIndex(index + 1);
        return `${nextItem.chapter}:${nextItem.verse}`;
      }
      finishUnlock();
    },
  });

  // Lock body scroll while overlay is mounted
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const handleEmergency = () => {
    voice.stop();
    setCallNotice(`Opening dialer for ${settings.emergencyNumber}…`);
    triggerEmergencyCall(settings.emergencyNumber);
  };

  return (
    <div
      className={s.lockOverlay}
      role="dialog"
      aria-modal="true"
      aria-label="Phone recitation lock"
    >
      <div className={s.lockInner}>
        <div className={s.lockTop}>
          <span className={s.lockBadge}>
            {unlocked ? <Unlock size={15} /> : <Lock size={15} />}
            {reason || "Recite to unlock"}
          </span>

          <div className={s.lockTopActions}>
            <button
              type="button"
              className={s.emergencyBtn}
              onClick={handleEmergency}
            >
              <PhoneCall size={15} aria-hidden="true" />
              Emergency Call ({settings.emergencyNumber})
            </button>
            {isPreview && !isAndroid && onExitPreview && (
              <button
                type="button"
                className={s.exitPreviewBtn}
                onClick={() => {
                  voice.stop();
                  onExitPreview();
                }}
              >
                Exit preview
              </button>
            )}
          </div>
        </div>

        {callNotice && (
          <div className={s.lockFallbackBanner} role="status">
            <span>{callNotice}</span>
          </div>
        )}

        {unlocked ? (
          <div className={s.unlockedBox} role="status">
            <CheckCircle2 size={46} color="#62c5a6" aria-hidden="true" />
            <h2>MashaAllah — Phone Unlocked</h2>
            <p>
              You completed {ayahs?.length ?? 0}{" "}
              {(ayahs?.length ?? 0) === 1 ? "ayah" : "ayat"}. Your Quran reading
              progress has been updated.
            </p>
            <button
              type="button"
              className={s.unlockDoneBtn}
              onClick={() =>
                onCompleteUnlock({
                  recitedKeys: (ayahs ?? []).map((a) => `${a.chapter}:${a.verse}`),
                  nextPosition: null,
                })
              }
            >
              Continue
            </button>
          </div>
        ) : !current ? (
          <div className={s.lockCard}>
            <p className={s.lockTranslation}>Preparing your recitation passage…</p>
          </div>
        ) : (
          <>
            <div className={s.lockProgressWrap}>
              <div className={s.lockProgressMeta}>
                <span>
                  {settings.target.unit === "page"
                    ? `Page ${current.page}`
                    : "Recitation progress"}
                </span>
                <strong>
                  Ayah {index + 1} of {ayahs.length}
                </strong>
              </div>
              <div className={s.lockSegments} aria-hidden="true">
                {ayahs.map((item, i) => (
                  <i
                    key={`${item.chapter}:${item.verse}`}
                    data-state={
                      i < index ? "done" : i === index ? "current" : "pending"
                    }
                  />
                ))}
              </div>
            </div>

            {offlineFallback && (
              <div className={s.lockFallbackBanner} role="status">
                <span>
                  <WifiOff size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
                  Offline mode: using bundled Al-Fatihah so you can still unlock.
                </span>
              </div>
            )}

            <section className={s.lockCard} aria-label="Ayah to recite">
              <div className={s.lockAyahHead}>
                <h2 className={s.lockSurah}>
                  {current.surahName} · Ayah {current.verse}
                </h2>
                <span className={s.lockMetaTag}>
                  Surah {current.chapter}:{current.verse} · p. {current.page}
                </span>
              </div>

              <div className={s.lockArabic} lang="ar" dir="rtl">
                <LiveAyahLine words={voice.state.words} />
              </div>

              {current.translation && (
                <p className={s.lockTranslation}>{current.translation}</p>
              )}

              <VoiceBar
                label={`${current.surahName} ${current.chapter}:${current.verse}`}
                status={voice.status}
                mode={voice.mode}
                cloudAvailable={voice.cloudAvailable}
                onModeChange={voice.setMode}
                state={voice.state}
                notice={voice.notice}
                onStart={voice.start}
                onStop={voice.stop}
                onReset={voice.reset}
                onRetry={voice.retry}
                onSkip={voice.skipCurrent}
                allowSkip={false}
              />

              {voice.status === "unsupported" && !isAndroid && onExitPreview && (
                <div className={s.lockFallbackBanner} role="alert">
                  <span>
                    This browser does not support speech recognition. Use Chrome
                    or the Android app for voice unlock.
                  </span>
                  <button
                    type="button"
                    className={s.exitPreviewBtn}
                    onClick={onExitPreview}
                  >
                    Close web lock
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        <p className={s.lockFooterNote}>
          Recite each word clearly to unlock · Emergency Call stays available at
          all times.
        </p>
      </div>
    </div>
  );
}
