import { chapterCatalog, openingRecitation, openingVerses } from "./quran-data.json";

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
const recitationId = "mishary-alafasy/r1";
const reciter = "Mishary Alafasy";

export const translationName = "Saheeh International";

// The catalogue and Al-Fatihah snapshot let the app open without an API request.
// Text and audio timings come from MP3Quran. Al Quran Cloud supplies the translation and meanings.
export const defaultChapterSummary: ChapterSummary = chapterCatalog[0];
export const defaultChapter: Chapter = { ...defaultChapterSummary, verses: openingVerses };

const chapters = new Map<number, Chapter>([[defaultChapter.id, defaultChapter]]);
const recitations = new Map<number, Recitation>([[defaultChapter.id, openingRecitation]]);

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

export async function loadChapter(id: number, signal?: AbortSignal): Promise<Chapter> {
  signal?.throwIfAborted();
  const summary = getChapterSummary(id);
  const cached = chapters.get(id);
  if (cached) return cached;

  const [source, translation] = await Promise.all([
    fetchData<TextResponse>(`${mp3Quran}/surahs/${id}/text`, signal),
    fetchData<TranslationResponse>(`${alQuranCloud}/surah/${id}/en.sahih`, signal),
  ]);

  if (source.surah !== id || translation.number !== id || source.ayahs.length !== summary.verseCount) {
    throw new Error("The surah text response was incomplete.");
  }

  const translatedVerses = new Map(translation.ayahs.map(verse => [verse.numberInSurah, verse.text]));
  const verses = source.ayahs.map(([number, sourceWords]): Verse => {
    const translation = translatedVerses.get(number);
    if (translation === undefined || sourceWords.length === 0) throw new Error("The ayah text was incomplete.");
    const words = sourceWords.map(([position, text]) => ({ position, text }));
    return { number, arabic: words.map(word => word.text).join(" "), translation, words };
  });

  const chapter = { ...summary, verses };
  chapters.set(id, chapter);
  return chapter;
}

export async function loadRecitation(id: number, signal?: AbortSignal): Promise<Recitation> {
  signal?.throwIfAborted();
  getChapterSummary(id);
  const cached = recitations.get(id);
  if (cached) return cached;

  const url = `${mp3Quran}/recitations/${recitationId}/surahs/${id}`;
  const [audio, verses, words] = await Promise.all([
    fetchData<AudioResponse>(url, signal),
    fetchData<VerseTimingResponse>(`${url}/ayah-timings`, signal),
    fetchData<WordTimingResponse>(`${url}/word-timings`, signal),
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
  recitations.set(id, recitation);
  return recitation;
}
