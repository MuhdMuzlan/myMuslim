export const tracks = ["read", "recall", "lessons"] as const;
export type Track = (typeof tracks)[number];
export type Goals = Record<Track, number>;
export type Passage = { chapter: number; first: number; last: number };
export function passageProgress(j: Journal, p?: Passage) {
  if (!p) return;
  const ids = Array.from(
    { length: p.last - p.first + 1 },
    (_, i) => p.chapter + ":" + (i + p.first),
  );
  const missing = ids.filter((id) => !j.cards[id] || j.cards[id].due <= j.day);
  const target = missing.find((id) => j.cards[id]) ?? missing[0] ?? ids[0];
  const due = missing.filter((id) => !!j.cards[id]);
  return {
    ids,
    target,
    ready: ids.length - missing.length,
    due,
    fresh: missing.length - due.length,
  };
}
export const defaults: Goals & { passage?: Passage } = {
  read: 5,
  recall: 2,
  lessons: 1,
};
type Card = { due: string; level: number };
export type Journal = {
  day: string;
  read: string[];
  recall: string[];
  lessons: string[];
  history: Record<string, Goals>;
  cards: Record<string, Card>;
  last?: string;
};
export const empty: Journal = {
  day: "",
  read: [],
  recall: [],
  lessons: [],
  history: {},
  cards: {},
};
export function dateKey(now = Date.now()) {
  return new Date(now + 8 * 3600000).toISOString().slice(0, 10);
}
export function offset(day: string, n: number) {
  return new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
}
export function counts(j: Journal): Goals {
  return {
    read: j.read.length,
    recall: j.recall.length,
    lessons: j.lessons.length,
  };
}
export function today(j: Journal, day: string) {
  if (j.day === day) return j;
  const history = { ...j.history };
  if (j.day) history[j.day] = counts(j);
  const start = offset(day, -6);
  for (const d in history) if (d < start || d >= day) delete history[d];
  return { ...empty, day, history, cards: j.cards, last: j.last };
}
export function mark(
  j: Journal,
  track: Track,
  ids: string[],
  remove = false,
): Journal {
  return {
    ...j,
    [track]: remove
      ? j[track].filter((id) => !ids.includes(id))
      : [...new Set([...j[track], ...ids])],
  };
}
export const intervals = [0, 1, 3, 7, 14, 30];
export function grade(j: Journal, id: string, remembered: boolean): Journal {
  const card = j.cards[id];
  const updated = mark(j, "recall", [id]);
  if (remembered && card?.due > j.day) return { ...updated, last: id };
  const level = remembered
    ? Math.min((card?.level ?? 0) + 1, intervals.length - 1)
    : 0;
  return {
    ...updated,
    last: id,
    cards: {
      ...j.cards,
      [id]: { level, due: offset(j.day, intervals[level]) },
    },
  };
}
export function dueCards(j: Journal) {
  return Object.keys(j.cards)
    .filter((id) => j.cards[id].due <= j.day)
    .sort((a, b) => j.cards[a].due.localeCompare(j.cards[b].due));
}
