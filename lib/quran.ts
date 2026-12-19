import { chapterCatalog, openingRecitation, openingVerses } from "./quran-data.json";
import { packFor } from "@/features/audio/downloads/storage";
import { voices, trackKey } from "@/features/audio/tracks";

export type ChapterSummary = {
  id: number;
  name: string;
  arabic: string;
  meaning: string;
  verseCount: number;
};

export type Verse = {
  number: number;
  arabic: string;
  translation: string;
  words: { position: number; text: string }[];
};

export type Chapter = ChapterSummary & { verses: Verse[] };

export type WordTiming = { position: number; start: number; end: number };
export type VerseTiming = { verse: number; start: number; end: number; words: WordTiming[] };
export type Recitation = { source: string; reciter: string; timings: VerseTiming[] };

type TextResponse = {
  surah: number;
  ayahs: [verse: number, words: [position: number, uthmani: string][]][];
};

type TranslationResponse = {
  number: number;
  ayahs: { numberInSurah: number; text: string }[];
};

type AudioResponse = {
  surah: number;
  files: { original: { url: string } };
};

type VerseTimingResponse = {
  surah: number;
  ayahs: [verse: number, startMs: number, endMs: number][];
};

type WordTimingResponse = {
  surah: number;
  words: [verse: number, position: number, startMs: number, endMs: number, occurrence: number][];
  estimated: number[];
};

const mp3Quran = "https://api.mp3quran.net/v4";
const alQuranCloud = "https://api.alquran.cloud/v1";

export const translationName = "Saheeh International";

// The catalogue and Al-Fatihah snapshot let the app open without an API request.
// Text and audio timings come from MP3Quran. Al Quran Cloud supplies the translation and meanings.
export const defaultChapterSummary: ChapterSummary = chapterCatalog[0];
export const defaultChapter: Chapter = { ...defaultChapterSummary, verses: openingVerses };

const openingMalay = [
  "Dengan nama Allah, Yang Maha Pemurah, lagi Maha Mengasihani.",
  "Segala puji tertentu bagi Allah, Tuhan yang memelihara dan mentadbirkan sekalian alam.",
  "Yang Maha Pemurah, lagi Maha Mengasihani.",
  "Yang Menguasai pemerintahan hari Pembalasan (hari Akhirat).",
  "Engkaulah sahaja (Ya Allah) Yang Kami sembah, dan kepada Engkaulah sahaja kami memohon pertolongan.",
  "Tunjukilah kami jalan yang lurus.",
  "Iaitu jalan orang-orang yang Engkau telah kurniakan nikmat kepada mereka, bukan (jalan) orang-orang yang Engkau telah murkai, dan bukan pula (jalan) orang-orang yang sesat.",
];

const chapters = new Map<number, Chapter>([[defaultChapter.id, defaultChapter]]);
const arabicChapters = new Map<number, Chapter>([[defaultChapter.id, defaultChapter]]);
const translations = new Map<string, string[]>([
  ["en.sahih/1", openingVerses.map((v) => v.translation)],
  ["ms.basmeih/1", openingMalay],
]);
const recitations = new Map<string, Recitation>([[trackKey({chapter:1,voice:0}), openingRecitation]]);

export async function listChapters(signal?: AbortSignal): Promise<ChapterSummary[]> {
  signal?.throwIfAborted();
  return chapterCatalog;
}

function getChapterSummary(id: number): ChapterSummary {
  const summary = chapterCatalog[id - 1];
  if (summary?.id !== id) throw new Error("Choose a surah from 1 through 114.");
  return summary;
}

async function fetchData<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`The Quran content service returned HTTP ${response.status}.`);
  const { data }: { data: T } = await response.json();
  return data;
}

export async function loadArabic(id: number, signal?: AbortSignal): Promise<Chapter> {
  signal?.throwIfAborted();
  const summary = getChapterSummary(id);
  const cached = arabicChapters.get(id);
  if (cached) return cached;
  const saved = await packFor(id);
  if (saved) return saved.chapter;

  const source = await fetchData<TextResponse>(`${mp3Quran}/surahs/${id}/text`, signal);

  if (source.surah !== id || source.ayahs.length !== summary.verseCount) {
    throw new Error("The surah text response was incomplete.");
  }

  const verses = source.ayahs.map(([number, sourceWords], index): Verse => {
    if (number !== index + 1 || sourceWords.length === 0) throw new Error("The ayah text was incomplete.");
    const words = sourceWords.map(([position, text]) => ({ position, text }));
    return { number, arabic: words.map(word => word.text).join(" "), translation: "", words };
  });

  const chapter = { ...summary, verses };
  arabicChapters.set(id, chapter);
  return chapter;
}

export async function loadTranslation(id: number, edition: "en.sahih" | "ms.basmeih", signal?: AbortSignal) {
  signal?.throwIfAborted();
  const key = edition + "/" + id;
  const cached = translations.get(key);
  if (cached) return cached;
  const saved = await packFor(id);
  if (saved) return edition==="ms.basmeih"?saved.malay:saved.chapter.verses.map(v=>v.translation);
  const summary = getChapterSummary(id);
  const data = await fetchData<TranslationResponse & { edition: { identifier: string } }>(
    `${alQuranCloud}/surah/${id}/${edition}`, signal);
  if (data.number !== id || data.edition.identifier !== edition || data.ayahs.length !== summary.verseCount ||
    data.ayahs.some((v,i) => v.numberInSurah !== i + 1 || !v.text?.trim())) throw Error("Incomplete translation");
  const text = data.ayahs.map(v => v.text);
  translations.set(key, text);
  return text;
}

export async function loadChapter(id: number, signal?: AbortSignal): Promise<Chapter> {
  signal?.throwIfAborted();
  const cached = chapters.get(id);
  if (cached) return cached;
  const [arabic, text] = await Promise.all([loadArabic(id, signal), loadTranslation(id, "en.sahih", signal)]);
  const chapter = {...arabic, verses: arabic.verses.map(v => ({...v, translation: text[v.number - 1]}))};
  chapters.set(id, chapter);
  return chapter;
}

export async function loadRecitation(id: number, signal?: AbortSignal, voice=0): Promise<Recitation> {
  signal?.throwIfAborted();
  getChapterSummary(id);
  const {name:reciter,code:recitationId}=voices[voice];
  const key=trackKey({chapter:id,voice});
  const cached = recitations.get(key);
  if (cached) return cached;
  const saved=await packFor(id,voice);
  if(saved)return saved.recitation;

  const url = `${mp3Quran}/recitations/${recitationId}/surahs/${id}`;
  const [audio, verses, words] = await Promise.all([
    fetchData<AudioResponse>(url, signal),
    fetchData<VerseTimingResponse>(`${url}/ayah-timings`, signal),
    fetchData<WordTimingResponse>(`${url}/word-timings`, signal).catch(() => {
      signal?.throwIfAborted();
      return {surah:id,words:[],estimated:[]};
    }),
  ]);

  if (audio.surah !== id || verses.surah !== id || words.surah !== id || !audio.files.original.url) {
    throw new Error("The recitation response was incomplete.");
  }

  const wordsByVerse = new Map<number, WordTiming[]>();
  const estimatedWords = new Set(words.estimated);

  words.words.forEach(([verse, position, startMs, endMs], index) => {
    if (verse < 1 || position < 1 || endMs <= startMs || estimatedWords.has(index)) return;
    const previous = wordsByVerse.get(verse) ?? [];
    previous.push({ position, start: startMs / 1000, end: endMs / 1000 });
    wordsByVerse.set(verse, previous);
  });

  const timings: VerseTiming[] = [];
  for (const [verse, startMs, endMs] of verses.ayahs) {
    if (verse < 1 || endMs <= startMs) continue;

    // Adjacent entries for a repeated ayah share its complete list of timed words.
    const previous = timings.at(-1);
    if (previous?.verse === verse) {
      previous.end = Math.max(previous.end, endMs / 1000);
      continue;
    }

    timings.push({ verse, start: startMs / 1000, end: endMs / 1000, words: wordsByVerse.get(verse) ?? [] });
  }

  const recitation = { source: audio.files.original.url, reciter, timings };
  recitations.set(key, recitation);
  return recitation;
}
