export type WordStatus =
  | "pending"
  | "active"
  | "matched"
  | "corrected"
  | "skipped"
  | "mistake";

export type AlignedWord = {
  position: number;
  text: string;
  status: WordStatus;
  spoken?: string;
};

export type AlignmentState = {
  cursor: number;
  words: AlignedWord[];
  mistakes: number;
  matched: number;
  completed: boolean;
  lastMistake?: {
    position: number;
    expected: string;
    spoken: string;
  };
};

// Map common Uthmani / defective-alif spellings to one canonical Imlaei stem
// so browser ASR output aligns with MP3Quran Uthmani word text.
const CANONICAL_STEMS: Record<string, string> = {
  الرحمان: "الرحمن",
  السموت: "السماوات",
  السموات: "السماوات",
  ذالك: "ذلك",
  هاذا: "هذا",
  هاذه: "هذه",
  هاولاء: "هولاء",
  الاه: "اله",
  لاكن: "لكن",
  العلمين: "العالمين",
  الصلوه: "الصلاه",
  الزكوه: "الزكاه",
  الحيوه: "الحياه",
  الغدوه: "الغداه",
  مشكوه: "مشكاه",
  نجوه: "نجاه",
  منوه: "مناه",
  يايها: "ياايها",
  اوليك: "اوليك",
  اولايك: "اوليك",
  ابراهم: "ابراهيم",
  اسمعيل: "اسماعيل",
  اسحق: "اسحاق",
  هرون: "هارون",
  سليمن: "سليمان",
  لقمن: "لقمان",
  شيطن: "شيطان",
  الشيطن: "الشيطان",
  صرط: "صراط",
  الصرط: "الصراط",
};

export function normalizeArabic(input: string): string {
  if (!input) return "";
  const s = input
    // Remove Quranic annotation signs & standard tashkeel EXCEPT dagger alif (\u0670)
    .replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED]/g, "")
    // Uthmani waw + dagger alif before ta marbuta -> alif (e.g. صلوٰة -> صلاة)
    .replace(/\u0648\u0670(?=\u0629)/g, "ا")
    // Tatweel + dagger alif -> alif (e.g. مَـٰلِكِ -> مالك, ٱلرَّحْمَـٰنِ -> الرحمان)
    .replace(/\u0640\u0670/g, "ا")
    // Remaining dagger alif -> alif
    .replace(/\u0670/g, "ا")
    // Remove remaining tatweel
    .replace(/\u0640/g, "")
    // Normalize alif, ya, ta marbuta, and hamza carriers (preserve standalone ء so ماء !== ما)
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    // Keep only Arabic letters (including ء) and whitespace
    .replace(/[^\u0621-\u064A\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!s) return "";
  return s
    .split(" ")
    .map((token) => CANONICAL_STEMS[token] ?? token)
    .join(" ");
}

export function tokenizeArabic(input: string): string[] {
  const normalized = normalizeArabic(input);
  return normalized ? normalized.split(" ") : [];
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

export function wordSimilarity(a: string, b: string): number {
  const na = normalizeArabic(a);
  const nb = normalizeArabic(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  const dist = levenshtein(na, nb);
  return Math.max(0, 1 - dist / maxLen);
}

export function isWordMatch(spoken: string, expected: string): boolean {
  const ns = normalizeArabic(spoken);
  const ne = normalizeArabic(expected);
  if (!ns || !ne) return false;
  if (ns === ne) return true;
  const minLen = Math.min(ns.length, ne.length);
  const maxLen = Math.max(ns.length, ne.length);
  // Short 1-3 character words (particles like في, من, لا, ما) require exact match
  // or a single optional conjunction prefix (و/ف/ب/ل) difference.
  if (minLen <= 3 && maxLen <= 3) return false;
  if (
    Math.abs(ns.length - ne.length) === 1 &&
    (ns.endsWith(ne) || ne.endsWith(ns)) &&
    /^[وفبل]/.test(ns.length > ne.length ? ns : ne)
  ) {
    return true;
  }
  const threshold = maxLen >= 5 ? 0.72 : 0.75;
  return wordSimilarity(ns, ne) >= threshold;
}

export function dedupeOverlap(
  previous: string[],
  incoming: string[],
  maxWindow = 5,
): string[] {
  const prevNorm = previous.map(normalizeArabic).filter(Boolean);
  const incNorm = incoming.map(normalizeArabic).filter(Boolean);
  if (!prevNorm.length || !incNorm.length) return incoming;

  const limit = Math.min(maxWindow, prevNorm.length, incNorm.length);
  for (let overlap = limit; overlap >= 1; overlap--) {
    let allMatch = true;
    for (let i = 0; i < overlap; i++) {
      if (prevNorm[prevNorm.length - overlap + i] !== incNorm[i]) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return incoming.slice(overlap);
  }
  return incoming;
}

function summarize(
  words: AlignedWord[],
  cursor: number,
  lastMistake?: AlignmentState["lastMistake"],
): AlignmentState {
  const boundedCursor = Math.max(0, Math.min(cursor, words.length));
  const finalWords = words.map((w, idx): AlignedWord => {
    if (idx === boundedCursor && w.status === "pending") {
      return { ...w, status: "active" };
    }
    if (idx !== boundedCursor && w.status === "active") {
      return { ...w, status: "pending" };
    }
    return w;
  });

  let matched = 0;
  let mistakes = 0;
  for (const w of finalWords) {
    if (w.status === "matched" || w.status === "corrected") matched++;
    if (w.status === "mistake" || w.status === "skipped") mistakes++;
  }
  const completed =
    finalWords.length > 0 && boundedCursor >= finalWords.length;

  return {
    cursor: boundedCursor,
    words: finalWords,
    mistakes,
    matched,
    completed,
    lastMistake,
  };
}

export function createAlignment(
  words: { position: number; text: string }[],
): AlignmentState {
  const initial: AlignedWord[] = words.map((w, idx) => ({
    position: w.position,
    text: w.text,
    status: idx === 0 ? "active" : "pending",
  }));
  return summarize(initial, 0);
}

export function skipCurrentWord(state: AlignmentState): AlignmentState {
  if (state.completed || state.cursor >= state.words.length) return state;
  const words = state.words.map((w, i) =>
    i === state.cursor ? { ...w, status: "skipped" as const } : w,
  );
  return summarize(words, state.cursor + 1, undefined);
}

export function applySpokenWords(
  state: AlignmentState,
  finalWords: string[],
  interimWords: string[] = [],
): AlignmentState {
  const words = state.words.map((w) => ({ ...w }));
  let cursor = state.cursor;
  let lastMistake = state.lastMistake;

  for (let idx = 0; idx < finalWords.length; idx++) {
    if (cursor >= words.length) break;
    const rawSpoken = finalWords[idx];
    const spoken = normalizeArabic(rawSpoken);
    if (!spoken) continue;

    const current = words[cursor];

    // 1. Direct match at cursor (or recovery from previous mistake)
    if (isWordMatch(spoken, current.text)) {
      words[cursor] = {
        ...current,
        status: current.status === "mistake" ? "corrected" : "matched",
        spoken: rawSpoken,
      };
      if (lastMistake?.position === current.position) lastMistake = undefined;
      cursor++;
      continue;
    }

    // 1b. Two spoken tokens merging into one Uthmani word (e.g. ["يا", "أيها"] -> يَـٰٓأَيُّهَا)
    if (idx + 1 < finalWords.length) {
      const nextNorm = normalizeArabic(finalWords[idx + 1]);
      if (nextNorm && isWordMatch(spoken + nextNorm, current.text)) {
        words[cursor] = {
          ...current,
          status: current.status === "mistake" ? "corrected" : "matched",
          spoken: rawSpoken + " " + finalWords[idx + 1],
        };
        if (lastMistake?.position === current.position) lastMistake = undefined;
        cursor++;
        idx++;
        continue;
      }
    }

    // 2. Recovery of a recently skipped word right behind cursor
    let recovered = false;
    for (let back = 1; back <= 2 && cursor - back >= 0; back++) {
      const prev = words[cursor - back];
      if (prev.status === "skipped" && isWordMatch(spoken, prev.text)) {
        words[cursor - back] = {
          ...prev,
          status: "corrected",
          spoken: rawSpoken,
        };
        recovered = true;
        break;
      }
    }
    if (recovered) continue;

    // 3. Lookahead (1..3 words) to recover if user skipped a word or ASR dropped a particle
    let foundAhead = -1;
    const maxLookahead = Math.min(3, words.length - 1 - cursor);
    for (let offset = 1; offset <= maxLookahead; offset++) {
      if (isWordMatch(spoken, words[cursor + offset].text)) {
        foundAhead = offset;
        break;
      }
    }

    if (foundAhead > 0) {
      for (let i = cursor; i < cursor + foundAhead; i++) {
        if (words[i].status === "pending" || words[i].status === "active") {
          words[i] = { ...words[i], status: "skipped" };
        }
      }
      words[cursor + foundAhead] = {
        ...words[cursor + foundAhead],
        status: "matched",
        spoken: rawSpoken,
      };
      cursor = cursor + foundAhead + 1;
      continue;
    }

    // 4. Ignore duplicate echo of the immediately preceding already-matched word
    if (
      cursor > 0 &&
      (words[cursor - 1].status === "matched" ||
        words[cursor - 1].status === "corrected") &&
      isWordMatch(spoken, words[cursor - 1].text)
    ) {
      continue;
    }

    // 5. Otherwise mark current expected word as a mistake and hold cursor for retry
    words[cursor] = {
      ...current,
      status: "mistake",
      spoken: rawSpoken,
    };
    lastMistake = {
      position: current.position,
      expected: current.text,
      spoken: rawSpoken,
    };
  }

  // Optimistic interim preview: advance only on clean direct matches (never lock mistakes)
  for (const rawInterim of interimWords) {
    if (cursor >= words.length) break;
    const spoken = normalizeArabic(rawInterim);
    if (!spoken) continue;
    const current = words[cursor];
    if (isWordMatch(spoken, current.text)) {
      words[cursor] = {
        ...current,
        status: current.status === "mistake" ? "corrected" : "matched",
        spoken: rawInterim,
      };
      cursor++;
    }
  }

  return summarize(words, cursor, lastMistake);
}
