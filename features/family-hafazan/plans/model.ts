import { z } from "zod";
import catalog from "../../../lib/quran-data.json" with { type: "json" };

export const modes = {
  read: {
    name: "Reading relay",
    guide: "Take turns reading aloud. Pass the phone after each ayah.",
  },
  echo: {
    name: "Listen & echo",
    guide: "The coach reads first. Hide the text and let the reader repeat it.",
  },
  recall: {
    name: "Memory chain",
    guide: "Recite from memory, then let your coach check the words.",
  },
};
export type Mode = keyof typeof modes;
export const plans = {
  short: {
    name: "Three short surahs",
    description: "Al-Ikhlas, Al-Falaq and An-Nas over three evenings.",
  },
  mulk: {
    name: "Al-Mulk together",
    description: "Explore five ayat each evening for six evenings.",
  },
  week: {
    name: "A week of recitation",
    description: "Seven evenings of short surahs, beginning with Al-Fatihah.",
  },
  custom: {
    name: "Our own passage",
    description:
      "Choose a surah, an ayah range and how much to read each evening.",
  },
};
export type Kind = keyof typeof plans;
const number = z.number().int().positive().max(286);
export const settings = z
  .object({
    kind: z.enum(["short", "mulk", "week", "custom"]),
    chapter: number.max(114),
    first: number,
    last: number,
    size: number.max(20),
    mode: z.enum(["guided", "read", "echo", "recall"]),
  })
  .refine(
    (c) =>
      c.first <= c.last &&
      c.last <= (catalog.chapterCatalog[c.chapter - 1]?.verseCount ?? 0),
  );
export type Settings = z.infer<typeof settings>;
export const initial: Settings = {
  kind: "short",
  chapter: 1,
  first: 1,
  last: 7,
  size: 5,
  mode: "guided",
};
export type Evening = {
  chapter: number;
  first: number;
  last: number;
  mode: Mode;
  prompt: string;
};
const prompts = [
  "Which words would you like to hear again? Ask your coach to read them slowly.",
  "Choose one ayah and take turns repeating it without looking.",
  "What helped you remember the next words? Share that tip with the family.",
  "Read the Malay meaning of one ayah together. Which word stood out?",
  "Choose a tricky phrase and practise it together three times.",
  "Which ayah feels easier now? Invite someone else to lead it.",
  "Who would like to lead next time? Choose a passage together.",
];
export function evenings(c: Settings): Evening[] {
  const chapters =
    c.kind === "short"
      ? [112, 113, 114]
      : c.kind === "week"
        ? [1, 94, 97, 103, 108, 109, 110]
        : [c.kind === "mulk" ? 67 : c.chapter];
  const days: Evening[] = [];
  for (const chapter of chapters) {
    const last =
      c.kind === "custom"
        ? c.last
        : catalog.chapterCatalog[chapter - 1].verseCount;
    const size = c.kind === "custom" ? c.size : c.kind === "mulk" ? 5 : last;
    for (
      let first = c.kind === "custom" ? c.first : 1;
      first <= last;
      first += size
    ) {
      const i = days.length;
      const mode =
        c.mode === "guided"
          ? (["read", "echo", "recall"] as const)[i % 3]
          : c.mode;
      days.push({
        chapter,
        first,
        last: Math.min(first + size - 1, last),
        mode,
        prompt: prompts[i % prompts.length],
      });
    }
  }
  return days;
}
export function range(e: Evening) {
  return (
    catalog.chapterCatalog[e.chapter - 1].name +
    " · " +
    e.first +
    (e.last > e.first ? "–" + e.last : "")
  );
}

export function shareCode(c: Settings) {
  return [
    c.kind,
    c.mode,
    ...(c.kind === "custom" ? [c.chapter, c.first, c.last, c.size] : []),
  ].join(".");
}
export function parseCode(code: string) {
  const [kind, mode, ...parts] = code.split(".");
  if (parts.length !== (kind === "custom" ? 4 : 0)) return;
  const [chapter, first, last, size] = parts.map(Number);
  const result = settings.safeParse({
    ...initial,
    kind,
    mode,
    ...(kind === "custom" ? { chapter, first, last, size } : {}),
  });
  if (result.success) return result.data;
}

export const turn = z.object({
  reader: z.number().int().min(0).max(5),
  chapter: number.max(114),
  verse: number,
});
export type Turn = z.infer<typeof turn>;
export const result = turn.extend({
  rating: z.enum(["read", "help", "assisted", "solo"]),
  day: z.number().int().nonnegative(),
  review: z.boolean(),
});
export type Result = z.infer<typeof result>;
export const game = z.object({
  paused: z.boolean().optional(),
  settings,
  players: z.array(z.string().min(1).max(22)).min(2).max(6),
  day: z.number().int().nonnegative(),
  history: z.array(result),
  round: z
    .object({
      mode: z.enum(["read", "echo", "recall"]),
      review: z.boolean(),
      turns: z.array(turn).min(1),
      index: z.number().int().nonnegative(),
    })
    .optional(),
});
export type Game = z.infer<typeof game>;
export function restore(raw: string | null) {
  if (!raw) return;
  try {
    const { data: g } = game.safeParse(JSON.parse(raw));
    if (!g || g.day > evenings(g.settings).length) return;
    if (
      g.round &&
      (g.round.index > g.round.turns.length ||
        g.round.index > g.history.length ||
        (!g.round.review && g.day === evenings(g.settings).length))
    )
      return;
    if (
      [...g.history, ...(g.round?.turns ?? [])].some(
        (t) =>
          t.reader >= g.players.length ||
          t.verse > catalog.chapterCatalog[t.chapter - 1].verseCount,
      )
    )
      return;
    return g;
  } catch {
    return;
  }
}

export function reviews(g: Game) {
  const pending = new Map<string, Turn>();
  for (const { reader, chapter, verse, rating } of g.history) {
    const id = [reader, chapter, verse].join(":");
    if (rating === "help" || rating === "assisted")
      pending.set(id, { reader, chapter, verse });
    if (rating === "solo") pending.delete(id);
  }
  return [...pending.values()];
}

export function begin(g: Game, mode: Mode, review = false): Game {
  if (g.round) return g;
  const e = evenings(g.settings)[g.day];
  if (!review && !e) return g;
  const n = review ? 0 : e.last - e.first + 1;
  const turns = review
    ? reviews(g)
    : Array.from({ length: Math.max(n, g.players.length) }, (_, i) => ({
        chapter: e.chapter,
        verse: e.first + (i % n),
        reader: (i + g.day) % g.players.length,
      }));
  if (!turns.length) return g;
  return {
    ...g,
    round: { turns, mode: review ? "recall" : mode, review, index: 0 },
  };
}

export function rate(g: Game, rating: Result["rating"]): Game {
  const r = g.round;
  if (!r || !r.turns[r.index] || (rating === "read") !== (r.mode === "read"))
    return g;
  const item = { ...r.turns[r.index], rating, day: g.day, review: r.review };
  return {
    ...g,
    history: [...g.history, item],
    round: { ...r, index: r.index + 1 },
  };
}
export function undo(g: Game): Game {
  const r = g.round;
  if (!r?.index) return g;
  return {
    ...g,
    round: { ...r, index: r.index - 1 },
    history: g.history.slice(0, -1),
  };
}
export function finish(g: Game): Game {
  if (!g.round || g.round.index !== g.round.turns.length) return g;
  return { ...g, day: g.day + (g.round.review ? 0 : 1), round: undefined };
}
