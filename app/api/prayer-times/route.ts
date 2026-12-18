import zones from "@/features/prayer-times/zones.json";

const months = "Jan Feb Mac Apr Mei Jun Jul Ogo Sep Okt Nov Dis".split(" ");
const aliases: Record<string, string> = {
  Ogos: "Ogo",
  Mar: "Mac",
  May: "Mei",
  Aug: "Ogo",
  Oct: "Okt",
  Dec: "Dis",
};

function parseDay(row: Record<string, string>) {
  const [day, label, year] = row.date.split("-");
  const month = months.indexOf(aliases[label] ?? label) + 1;
  const times = [
    row.fajr,
    row.syuruk,
    row.dhuhr,
    row.asr,
    row.maghrib,
    row.isha,
  ];
  if (
    !month ||
    !/^\d{4}$/.test(year) ||
    !/^\d{1,2}$/.test(day) ||
    times.some((time) => !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time))
  )
    throw Error("Invalid timetable");
  return {
    date: [year, String(month).padStart(2, "0"), day.padStart(2, "0")].join(
      "-",
    ),
    hijri: row.hijri,
    times: times.map((t) => t.slice(0, 5)),
  };
}

export async function GET(request: Request) {
  const zone = new URL(request.url).searchParams.get("zone");
  if (!zones.some((z) => z.jakimCode === zone)) {
    return Response.json({ error: "Unknown prayer zone" }, { status: 400 });
  }
  try {
    const response = await fetch(
      "https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=week&zone=" +
        zone,
      { signal: AbortSignal.timeout(9000), next: { revalidate: 14400 } },
    );
    if (!response.ok) throw Error();
    const data = await response.json();
    if (data.zone !== zone || !data.prayerTime?.length) throw Error();
    return Response.json({ zone, days: data.prayerTime.map(parseDay) });
  } catch {
    return Response.json(
      { error: "JAKIM timetable unavailable" },
      { status: 503 },
    );
  }
}
