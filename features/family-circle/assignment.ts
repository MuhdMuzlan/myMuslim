export type Board = {
  members: { id: string; name: string }[];
  completed: { juz: number }[];
  reserved: { juz: number; reader: string }[];
};
export function assignmentLabel(
  board: Board | null,
  juz: number,
  uid?: string,
) {
  if (board?.completed.some((c) => c.juz === juz))
    return "Preview only · Completed";
  const holder = board?.reserved.find((r) => r.juz === juz);
  if (!holder)
    return board ? "Preview only · Available to reserve" : "Preview only";
  if (holder.reader === uid) return "Reserved by you";
  return (
    "Preview only · Reserved by " +
    (board?.members.find((m) => m.id === holder.reader)?.name ||
      "another member")
  );
}
export function nextAvailable(board: Board, juz: number) {
  const taken = new Set(
    [...board.reserved, ...board.completed].map((r) => r.juz),
  );
  for (let step = 1; step < 30; step++) {
    const candidate = ((juz + step - 1) % 30) + 1;
    if (!taken.has(candidate)) return candidate;
  }
  return null;
}
export function following(
  pin: { chapter: number; verse: number },
  verseCount: number,
  last: { chapter: number; verse: number },
) {
  if (pin.chapter === last.chapter && pin.verse === last.verse) return null;
  return pin.verse === verseCount
    ? { chapter: pin.chapter + 1, verse: 1 }
    : { chapter: pin.chapter, verse: pin.verse + 1 };
}
