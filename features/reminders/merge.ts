export type Reminder = {
  id: string;
  title: string;
  category: string;
  time: string;
  done?: string;
};
export function missing(account: Reminder[], guests: Reminder[]) {
  const seen = [...account];
  return guests.filter((g) => {
    if (
      !g ||
      ![g.id, g.title, g.time, g.category].every(
        (v) => typeof v === "string" && v.trim(),
      ) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(g.time)
    )
      return false;
    if (
      seen.some(
        (a) =>
          a.id === g.id ||
          (a.time === g.time &&
            a.title.trim().toLowerCase() === g.title.trim().toLowerCase() &&
            a.category === g.category),
      )
    )
      return false;
    seen.push(g);
    return true;
  });
}
export function guestReminders(): Reminder[] {
  try {
    const rows = JSON.parse(localStorage.getItem("myMuslim:goals") || "[]");
    return Array.isArray(rows) ? missing([], rows) : [];
  } catch {
    return [];
  }
}
