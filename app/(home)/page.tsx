"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import {
  Bell,
  BellOff,
  CalendarDays,
  ChevronRight,
  Clock,
} from "lucide-react";
import {
  Prayer,
  PrayerBanner,
  usePrayer,
} from "@/features/prayer-times/Prayer";
import { hijri } from "@/features/prayer-times/hijri";
import { AdzanPanel } from "@/features/adzan/AdzanPanel";
import { useAdzan } from "@/features/adzan/AdzanHost";
import { Tadarus } from "@/features/tadarus/Tadarus";
import { Circle } from "@/features/family-circle/Circle";
import { DailyPlan } from "@/features/goals/DailyPlan";
import { Continue } from "@/features/reader/Continue";
import { PrimaryHeader } from "@/components/PrimaryHeader";
import { useAccount } from "@/features/account/Session";
import "./home.css";

function formatRemaining(minutes: number) {
  if (minutes <= 0) return "now";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `in ${h}h ${m}m` : `in ${m}m`;
}

export default function Home() {
  const p = usePrayer();
  const adzan = useAdzan();
  const { profile } = useAccount();
  const [failed, show] = useState(false);
  const [active, view] = useState("quran");

  useEffect(() => {
    const warn = () => show(true);
    const move = () => {
      const name = location.hash.slice(1) || "quran";
      view(name);
      if (location.hash)
        document.getElementById(name)?.scrollIntoView({ behavior: "instant" });
    };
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
        </div>

        <aside className="prayer-strip" aria-label="Next prayer and Adzan">
          <div className="prayer-strip-main">
            <Clock size={17} aria-hidden="true" />
            {p.next ? (
              <span>
                <strong>
                  {p.next.name} · {p.next.at}
                </strong>{" "}
                <small>
                  {formatRemaining(p.next.remaining)}
                  {p.place ? " · " + p.place.area : ""}
                </small>
              </span>
            ) : (
              <span>
                <strong>Prayer times</strong>{" "}
                <small>Choose your area to show times &amp; Adzan</small>
              </span>
            )}
          </div>
          <div className="prayer-strip-actions">
            {!p.place ? (
              <a
                href="#prayer"
                className="adzan-chip"
                onClick={() => view("prayer")}
              >
                Set prayer area
              </a>
            ) : (
              <button
                type="button"
                className="adzan-chip"
                aria-pressed={adzan.settings.enabled && !adzan.mutedToday}
                onClick={() =>
                  adzan.mutedToday && adzan.settings.enabled
                    ? adzan.resume()
                    : adzan.save({
                        ...adzan.settings,
                        enabled: !adzan.settings.enabled,
                      })
                }
              >
                {adzan.settings.enabled ? (
                  <>
                    <Bell size={14} aria-hidden="true" />{" "}
                    {adzan.mutedToday
                      ? "Resume Adzan"
                      : adzan.quietNow
                        ? "Quiet hours"
                        : !adzan.next
                          ? "Check schedule"
                          : "Adzan on"}
                  </>
                ) : (
                  <>
                    <BellOff size={14} aria-hidden="true" /> Adzan off
                  </>
                )}
              </button>
            )}
            <a href="#prayer" onClick={() => view("prayer")}>
              Times &amp; Adzan <ChevronRight size={15} />
            </a>
          </div>
        </aside>

        <section id="quran" aria-labelledby="quran-heading">
          <div className="row heading">
            <h2 id="quran-heading">Al-Quran</h2>
            <Link href="/hafazan">
              Hafazan &amp; Live Recall <ChevronRight size={16} />
            </Link>
          </div>
          <div className="quran-layout">
            <Continue />
            <DailyPlan />
            <Tadarus />
          </div>
        </section>

        <section id="tadarus" aria-labelledby="tadarus-heading">
          <div className="row heading">
            <h2 id="tadarus-heading">Tadarus Groups</h2>
          </div>
          <Circle today={null} key={profile?.id ?? "guest"} />
        </section>

        <section id="prayer" aria-labelledby="prayer-heading">
          <div className="row heading">
            <h2 id="prayer-heading">Prayer Times &amp; Adzan</h2>
            <Link href="/prayer-times">
              Weekly timetable <ChevronRight size={16} />
            </Link>
          </div>
          <div className="pair wide">
            <article className="box daily">
              <PrayerBanner p={p} />
              <Prayer p={p} />
            </article>
            <div className="stack">
              <AdzanPanel />
            </div>
          </div>
        </section>

        <footer>
          {profile ? "Account sync" : "Guest · Saved on this device"} · Al-Quran
          reading, live voice tracking, Hafazan &amp; Tadarus · Prayer times
          from JAKIM e-Solat
        </footer>
      </div>
    </div>
  );
}
