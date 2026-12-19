export const rules = {
  ham_wasl: ["silent", "Hamzah wasal"],
  laam_shamsiyah: ["silent", "Lam syamsiah"],
  slnt: ["silent", "Huruf senyap"],
  madda_normal: ["mad", "Mad asli"],
  madda_permissible: ["mad", "Mad jaiz"],
  madda_necessary: ["mad", "Mad lazim"],
  madda_obligatory: ["mad", "Mad wajib"],
  madda_obligatory_mottasel: ["mad", "Mad wajib muttasil"],
  madda_obligatory_monfasel: ["mad", "Mad jaiz munfasil"],
  ghunnah: ["nasal", "Ghunnah"],
  ikhafa: ["hidden", "Ikhfa’"],
  ikhafa_shafawi: ["hidden", "Ikhfa’ syafawi"],
  iqlab: ["change", "Iqlab"],
  idgham_ghunnah: ["merge", "Idgham dengan dengung"],
  idgham_wo_ghunnah: ["merge", "Idgham tanpa dengung"],
  idgham_shafawi: ["merge", "Idgham syafawi"],
  idgham_mutajanisayn: ["merge", "Idgham mutajanisain"],
  idgham_mutaqaribayn: ["merge", "Idgham mutaqaribain"],
  qalaqah: ["echo", "Qalqalah"],
} as const;
export type Rule = keyof typeof rules;
type Piece = { text: string; rule?: Rule };

// Interpret only the provider's rule tags. Never inject API markup into the DOM.
export function parseRules(input: string): Piece[] {
  if (input.includes("&")) return [];
  const pieces: Piece[] = [];
  const stack: (Rule | undefined)[] = [];
  for (const part of input.split(/(<[^>]*>)/)) {
    if (!part) continue;
    if (part === "</rule>") {
      if (!stack.length) return [];
      stack.pop();
    } else if (part.startsWith("<")) {
      const tag = part.match(/^<rule class=([a-z_-]+)>$/)?.[1];
      if (!tag) return [];
      if (tag === "custom-alef-maksora") stack.push(stack.at(-1));
      else if (Object.hasOwn(rules, tag)) stack.push(tag as Rule);
      else return [];
    } else pieces.push({ text: part, rule: stack.at(-1) });
  }
  return stack.length ? [] : pieces;
}

type RawWord = {
  position: number;
  char_type_name: string;
  audio_url: string | null;
  text_uthmani: string;
  text_uthmani_tajweed: string | null;
  translation: { text: string; language_name: string };
  transliteration: { text: string | null };
};
export type Word = {
  arabic: string;
  parts: Piece[];
  meaning: string;
  roman: string;
  audio: string | null;
};
type ResponseData = { verses: { verse_key: string; words: RawWord[] }[] };
export function studyData(
  data: ResponseData,
  id: number,
  count: number,
): Word[][] {
  if (data.verses.length !== count) throw Error("Incomplete surah");
  return data.verses.map((v, i) => {
    const words = v.words.filter((w) => w.char_type_name === "word");
    if (v.verse_key !== id + ":" + (i + 1) || !words.length)
      throw Error("Unexpected ayah");
    return words.map((w, index) => {
      if (
        !w.text_uthmani ||
        w.position !== index + 1 ||
        w.translation.language_name !== "english"
      )
        throw Error("Unexpected word");
      const parts = parseRules(w.text_uthmani_tajweed ?? "");
      return {
        arabic: w.text_uthmani,
        parts,
        meaning: w.translation.text,
        roman: w.transliteration?.text ?? "",
        audio:
          w.audio_url && /^wbw\/\d{3}_\d{3}_\d{3}\.mp3$/.test(w.audio_url)
            ? "https://audio.qurancdn.com/" + w.audio_url
            : null,
      };
    });
  });
}

const cache = new Map<number, Word[][]>();
export async function loadWords(
  id: number,
  count: number,
  signal: AbortSignal,
) {
  const stored = cache.get(id);
  if (stored) return stored;
  const response = await fetch(
    "https://api.quran.com/api/v4/verses/by_chapter/" +
      id +
      "?words=true&word_fields=text_uthmani_tajweed,text_uthmani&per_page=300",
    { signal },
  );
  if (!response.ok) throw Error("Study service unavailable");
  const words = studyData(await response.json(), id, count);
  if (cache.size >= 4) cache.delete(cache.keys().next().value!);
  cache.set(id, words);
  return words;
}
