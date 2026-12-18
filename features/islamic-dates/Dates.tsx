import type { Schedule } from "../prayer-times/Prayer";

const months =
  "Muharram|Safar|Rabiulawal|Rabiulakhir|Jamadilawal|Jamadilakhir|Rejab|Syaaban|Ramadan|Syawal|Zulkaedah|Zulhijjah".split(
    "|",
  );
export function hijri(value?: string) {
  if (!value) return "";
  const [y, m, d] = value.split("-").map(Number);
  return d + " " + months[m - 1] + " " + y + "H";
}
export function Dates({ p }: { p: Schedule }) {
  const m = Number(p.today?.hijri.split("-")[1]);
  const d = Number(p.today?.hijri.split("-")[2]);
  const events: [number, number, string][] = [
    [1, 1, "Awal Muharram"],
    [1, 10, "Ashura"],
    [3, 12, "Maulidur Rasul"],
    [7, 27, "Isra’ & Mi’raj"],
    [9, 1, "Ramadan"],
    [9, 17, "Nuzul Al-Quran"],
    [10, 1, "Aidilfitri"],
    [12, 9, "Arafah"],
    [12, 10, "Aidiladha"],
  ];
  for (let i = 1; i <= 12; i++)
    if (i !== 9) events.push([i, i === 12 ? 14 : 13, "Ayyamul Bidh"]);
  const rank = ([month, day, title]: [number, number, string]) =>
    title === "Ayyamul Bidh" && m === month && d >= day && d <= 15
      ? 0
      : (month * 32 + day - m * 32 - d + 384) % 384;
  return (
    <div className="calendar-list">
      <h3>Upcoming dates</h3>
      <a
        className="official-source"
        href="https://www.e-solat.gov.my/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Check JAKIM’s official calendar ↗
      </a>
      {p.today ? (
        events
          .sort((a, b) => rank(a) - rank(b))
          .slice(0, 2)
          .map(([month, day, title]) => (
            <div key={month + title} className="entry">
              {title}
              <span>
                {day}
                {title === "Ayyamul Bidh" ? "–15" : ""} {months[month - 1]}
              </span>
            </div>
          ))
      ) : (
        <p>
          {p.zone
            ? "Waiting for the local calendar."
            : "Choose your prayer area to see local Hijri dates."}
        </p>
      )}
    </div>
  );
}
