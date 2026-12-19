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
    ready: ids.filter((id) => j.cards[id]?.level > 0 && j.cards[id].due > j.day)
      .length,
    assisted: ids.filter(
      (id) => j.cards[id]?.level === 0 && j.cards[id].due > j.day,
    ).length,
    due,
    fresh: missing.length - due.length,
  };
}
export type Pace = "steady" | "frequent" | "extended";
export type LearningGoals = Goals & {
  passage?: Passage;
  pace?: Pace;
  reviewsOnly?: boolean;
  sessionMinutes?: number;
  newPerSession?: number;
};
export const defaults: LearningGoals = {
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
export const schedules = {
  steady: intervals,
  frequent: [0, 1, 2, 4, 7, 14],
  extended: [0, 2, 5, 10, 21, 45],
};
export function grade(
  j: Journal,
  id: string,
  remembered: boolean | "help",
  pace: Pace = "steady",
): Journal {
  const card = j.cards[id];
  const updated = mark(j, "recall", [id]);
  if (remembered === true && card?.due > j.day) return { ...updated, last: id };
  const level =
    remembered === true
      ? Math.min((card?.level ?? 0) + 1, intervals.length - 1)
      : 0;
  return {
    ...updated,
    last: id,
    cards: {
      ...j.cards,
      [id]: {
        level,
        due: offset(j.day, remembered === "help" ? 1 : schedules[pace][level]),
      },
    },
  };
}
export function revisionQueue(j: Journal, goals: LearningGoals) {
  const due = dueCards(j);
  const fresh =
    passageProgress(j, goals.passage)?.ids.filter((id) => !j.cards[id]) ?? [];
  // A missed ayah can be retried even if today's unique count met the goal.
  const retry = due.filter((id) => j.recall.includes(id));
  const other = due.filter((id) => !j.recall.includes(id));
  const room = goals.recall ? Math.max(0, goals.recall - j.recall.length) : 20;
  return [...retry, ...other, ...fresh].slice(0, retry.length + room);
}
export function dueCards(j: Journal) {
  return Object.keys(j.cards)
    .filter((id) => j.cards[id].due <= j.day)
    .sort(
      (a, b) =>
        j.cards[a].due.localeCompare(j.cards[b].due) ||
        j.cards[a].level - j.cards[b].level ||
        a.localeCompare(b, "en", { numeric: true }),
    );
}

// Keep the goal in unique ayat. A short session can cover part of the goal.
export function dailyRevision(j: Journal, goals: LearningGoals) {
  const due = dueCards(j);
  const retry = due.filter((id) => j.recall.includes(id));
  const review = due.filter((id) => !j.recall.includes(id));
  const passage =
    goals.passage ??
    (!goals.reviewsOnly ? { chapter: 1, first: 1, last: 7 } : undefined);
  const fresh = (passageProgress(j, passage)?.ids ?? []).filter(
    (id) => !j.cards[id],
  );
  const newLimit = goals.newPerSession ?? 20;
  const capacity = goals.recall
    ? Math.max(0, goals.recall - j.recall.length)
    : 20;
  const candidates = [
    ...retry,
    ...[...review, ...fresh.slice(0, newLimit)].slice(0, capacity),
  ];
  const queue = candidates.length ? candidates : review;
  const ids: string[] = [];
  let seconds = 0;
  for (const id of queue) {
    const cost = !j.cards[id] ? 90 : j.cards[id].level === 0 ? 60 : 40;
    if (
      ids.length >= 20 ||
      (ids.length &&
        goals.sessionMinutes &&
        seconds + cost > goals.sessionMinutes * 60)
    )
      break;
    ids.push(id);
    seconds += cost;
  }
  const difficult = ids.filter((id) => j.cards[id]?.level === 0);
  const unseen = ids.filter((id) => !j.cards[id]);
  return {
    ids,
    minutes: Math.ceil(seconds / 60),
    difficult: difficult.length,
    fresh: unseen.length,
    reviews: ids.length - unseen.length - difficult.length,
    extra: !candidates.length && !!review.length,
  };
}
export function mastery(j: Journal, id: string) {
  const card = j.cards[id];
  return !card
    ? "unseen"
    : card.due <= j.day
      ? "due"
      : card.level === 0
        ? "learning"
        : card.level >= 3
          ? "consistent"
          : "recalled";
}
