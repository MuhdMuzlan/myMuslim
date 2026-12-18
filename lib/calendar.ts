type CalendarItem = {
  id: string;
  title: string;
  start: string;
  mosque?: string;
  speaker?: string;
};
export function calendar(item: CalendarItem, daily = false) {
  const stamp = (n: number) =>
    new Date(n).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const escape = (s: string) =>
    s.replace(/[\r\n]/g, " ").replace(/[\\,;]/g, (c) => "\\" + c);
  const start = Date.parse(item.start + "+08:00");
  if (!Number.isFinite(start)) return undefined;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//myMuslim//Events//EN",
    "BEGIN:VEVENT",
    "UID:" + item.id + "@mymuslim",
    "DTSTAMP:" + stamp(Date.now()),
    "DTSTART:" + stamp(start),
    "DURATION:PT15M",
    ...(daily ? ["RRULE:FREQ=DAILY"] : []),
    "SUMMARY:" + escape(item.title),
    "LOCATION:" + escape(item.mosque ?? ""),
    "DESCRIPTION:" + escape(item.speaker ?? ""),
    "BEGIN:VALARM",
    daily ? "TRIGGER:PT0M" : "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    "DESCRIPTION:" + escape(item.title),
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  return (
    "data:text/calendar;charset=utf-8," + encodeURIComponent(lines.join("\r\n"))
  );
}
