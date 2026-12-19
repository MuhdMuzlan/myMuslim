"use client";
import {
  Prayer,
  usePrayer,
  PrayerBanner,
} from "@/features/prayer-times/Prayer";
import { names } from "@/features/prayer-times/schedule";
import { hijri } from "@/features/prayer-times/hijri";
import { AdzanPanel } from "@/features/adzan/AdzanPanel";
import "../(home)/home.css";

export default function Timetable() {
  const p = usePrayer();
  return (
    <div className="muslim page">
      <h1>Prayer times &amp; Adzan</h1>
      <div className="pair wide" style={{ marginTop: 14 }}>
        <article className="box daily">
          <PrayerBanner p={p} />
          <Prayer p={p} />
          <div
            className="row"
            style={{
              padding: "12px 18px 16px",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <small>
              {p.today ? hijri(p.today.hijri) + " · " : ""}Malaysia time
            </small>
            <a
              className="official-source"
              href="https://www.e-solat.gov.my/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Verify on JAKIM e-Solat ↗
            </a>
          </div>
        </article>
        <div className="stack">
          <AdzanPanel />
        </div>
      </div>

      {p.today && (
        <section className="box week" style={{ marginTop: 18 }}>
          <h2>Weekly timetable</h2>
          <table aria-label="Weekly prayer times">
            <thead>
              <tr>
                {[
                  "Date",
                  "Subuh",
                  "Syuruk",
                  "Zohor",
                  "Asar",
                  "Maghrib",
                  "Isyak",
                ].map((n) => (
                  <th key={n}>{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.days
                .filter((d) => d.date >= p.date)
                .slice(0, 7)
                .map((d, index) => (
                  <tr key={d.date}>
                    <th scope="row">
                      {index === 0
                        ? "Today · "
                        : index === 1
                          ? "Tomorrow · "
                          : ""}
                      {new Date(d.date + "T12:00:00+08:00").toLocaleDateString(
                        "en-GB",
                        {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          timeZone: "Asia/Kuala_Lumpur",
                        },
                      )}
                    </th>
                    {d.times.map((time, i) => (
                      <td key={i}>
                        <small aria-hidden="true">{names[i]}</small>
                        {time}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
