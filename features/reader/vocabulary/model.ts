export type Card = {
  id: string;
  arabic: string;
  meaning: string;
  roman: string;
  level: number;
  due: number;
};
export function rateWord(card: Card, known: boolean, now: number) {
  const level = known ? Math.min(5, card.level + 1) : 0;
  return { ...card, level, due: now + [0, 1, 3, 7, 14, 30][level] * 86400000 };
}
export function loadCards(raw: string | null): Card[] {
  const data = JSON.parse(raw ?? "[]");
  if (!Array.isArray(data)) throw Error();
  return data.filter(
    (c) =>
      /^\d+:\d+:\d+$/.test(c?.id) &&
      typeof c.arabic === "string" &&
      typeof c.meaning === "string" &&
      typeof c.roman === "string" &&
      Number.isInteger(c.level) &&
      c.level >= 0 &&
      c.level <= 5 &&
      Number.isFinite(c.due),
  );
}
