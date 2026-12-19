"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { Sun, MoonStar, CalendarDays, ChevronRight, Moon } from "lucide-react";
import {
  Prayer,
  PrayerBanner,
  usePrayer,
} from "@/features/prayer-times/Prayer";
import { Dates, hijri } from "@/features/islamic-dates/Dates";
import { Reminders } from "@/features/reminders/Reminders";
import { Fasting } from "@/features/fasting/Fasting";
import { Zakat } from "@/features/zakat/Zakat";
import { Tadarus } from "@/features/tadarus/Tadarus";
import { Circle } from "@/features/family-circle/Circle";
import { Events } from "@/features/events/Events";
import { Qibla } from "@/features/qibla/Qibla";
import { Tasbih } from "@/features/tasbih/Tasbih";
import { Infak } from "@/features/infak/Infak";
import { DailyPlan } from "@/features/goals/DailyPlan";
import { Today } from "@/features/today/Today";
import { Continue } from "@/features/reader/Continue";
import { useSaved } from "@/features/useSaved";
import { PrimaryHeader } from "@/components/PrimaryHeader";
import { useAccount } from "@/features/account/Session";
import { Popup } from "@/components/Popup";
import "./home.css";

export default function Home() {
  const p = usePrayer();
  const [today, setToday] = useState<HTMLDivElement | null>(null);
  const { profile } = useAccount();
  const [ramadan, toggle] = useSaved("ramadan", false);
  const [failed, show] = useState(false);
  const [active, view] = useState("home");
  useEffect(() => {
    const warn = () => show(true);
    const move = () => {
      const name = location.hash.slice(1) || "home";
      view(name);
      if (location.hash)
        document.getElementById(name)?.scrollIntoView({ behavior: "instant" });
    };
    // Restore the section after the browser's own history scroll restoration.
    const frame = requestAnimationFrame(move);
    window.addEventListener("storage-failed", warn);
    window.addEventListener("hashchange", move);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("storage-failed", warn);
      window.removeEventListener("hashchange", move);
    };
  }, []);
  return (
    <div className="muslim dashboard" id="home">
      <PrimaryHeader active={active} onSelect={view} />
      <div className="wrap">
        {failed && (
          <p role="alert">
            Storage unavailable. Changes may be lost on reload.
          </p>
        )}
        <div className="welcome row">
          <div>
            <h1>
              Assalamualaikum
              {profile ? ", " + profile.name.split(" ")[0] : ""}
            </h1>
            <div className="today">
              <CalendarDays size={16} />
              {p.date &&
                new Date(p.date + "T12:00:00+08:00").toLocaleDateString(
                  "en-GB",
                  { timeZone: "Asia/Kuala_Lumpur", dateStyle: "full" },
                )}
              {p.today && <span>{hijri(p.today.hijri)}</span>}
            </div>
          </div>
          <button
            className="ramadan"
            aria-pressed={ramadan}
            onClick={() => toggle(!ramadan)}
          >
            {ramadan ? <Sun size={17} /> : <Moon size={17} />}Ramadan mode
            <i />
          </button>
        </div>
        <section id="ibadah" aria-labelledby="ibadah-heading">
          <div className="row heading">
            <h2 id="ibadah-heading">myIbadah</h2>
            <Link href="/prayer-times">
              Weekly timetable
              <ChevronRight size={16} />
            </Link>
          </div>
          <div className="pair wide">
            <article className="box daily">
              <PrayerBanner p={p} />
              <Prayer p={p} />
            </article>
            <div className="stack">
              <Today
                next={p.next}
                mount={setToday}
                key={profile?.id ?? "guest"}
              />
              <Reminders date={p.date} time={p.time} />
              <article className="box utilities">
                <h3>Quick tools</h3>
                <div className="tools">
                  <Qibla />
                  <Tasbih />
                  <Popup
                    title="Fasting tracker"
                    label={
                      <>
                        <MoonStar />
                        {ramadan ? "Qada" : "Puasa"}
                      </>
                    }
                  >
                    <Fasting date={p.date} ramadan={false} />
                  </Popup>
                  <Zakat suggestion={p.place?.state} />
                </div>
                <Popup
                  title="Islamic calendar"
                  label={
                    <>
                      <CalendarDays size={17} />
                      Islamic dates
                      <ChevronRight size={16} />
                    </>
                  }
                >
                  <Dates p={p} />
                </Popup>
              </article>
            </div>
          </div>
          {ramadan && <Fasting date={p.date} ramadan />}
        </section>
        <section id="quran" aria-labelledby="quran-heading">
          <div className="row heading">
            <h2 id="quran-heading">myQuran</h2>
            <Link href="/hafazan">
              Hafazan <ChevronRight size={16} />
            </Link>
          </div>
          <div className="quran-layout">
            <Continue />
            <DailyPlan />
            <Tadarus />
          </div>
        </section>
        <section id="community" aria-labelledby="community-heading">
          <div className="row heading">
            <h2 id="community-heading">myCommunity</h2>
            <Infak />
          </div>
          <Link href="/family-hafazan" className="family-hafazan-link">
            <span><strong>Family Hafazan</strong><small>Guided reading and memory games · Share one device</small></span>
            <ChevronRight size={21} aria-hidden="true"/>
          </Link>
          <Circle today={today} key={profile?.id ?? "guest"} />
          <Events />
        </section>
        <footer>
          {profile ? "Account sync" : "Guest · Saved on this device"} · Prayer
          times from JAKIM e-Solat · Malaysia time
        </footer>
      </div>
    </div>
  );
}
