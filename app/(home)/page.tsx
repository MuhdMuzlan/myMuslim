"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import {
  Bell,
  BellOff,
  CalendarDays,
  ChevronRight,
  Clock,
  Lock,
  Users,
} from "lucide-react";
import { usePrayer } from "@/features/prayer-times/Prayer";
import { hijri } from "@/features/prayer-times/hijri";
import { useAdzan } from "@/features/adzan/AdzanHost";
import { Tadarus } from "@/features/tadarus/Tadarus";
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

  useEffect(() => {
    const warn = () => show(true);
    window.addEventListener("storage-failed", warn);
    return () => window.removeEventListener("storage-failed", warn);
  }, []);

  return (
    <div className="muslim dashboard" id="home">
      <PrimaryHeader active="" />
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
              <Link href="/prayer-times" className="adzan-chip">
                Set prayer area
              </Link>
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
            <Link href="/prayer-times">
              Times &amp; Adzan <ChevronRight size={15} />
            </Link>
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

        <section className="home-shortcuts" aria-label="Quick destinations">
          <Link href="/tadarus" className="box shortcut-card">
            <div className="shortcut-top">
              <Users size={20} aria-hidden="true" />
              <h3>Tadarus Groups</h3>
              <ChevronRight size={18} aria-hidden="true" />
            </div>
            <p>
              Create a private 30-juz khatam group, share single-use invite
              codes, and schedule Surah Night.
            </p>
          </Link>

          <Link href="/prayer-times" className="box shortcut-card">
            <div className="shortcut-top">
              <Clock size={20} aria-hidden="true" />
              <h3>Prayer Times &amp; Adzan</h3>
              <ChevronRight size={18} aria-hidden="true" />
            </div>
            <p>
              {p.next
                ? `Next: ${p.next.name} at ${p.next.at}${p.place ? " · " + p.place.area : ""}. View weekly JAKIM timetable and Adzan reminders.`
                : "Choose your JAKIM district for daily & weekly prayer times and offline Adzan reminders."}
            </p>
          </Link>

          <Link href="/lock" className="box shortcut-card">
            <div className="shortcut-top">
              <Lock size={20} aria-hidden="true" />
              <h3>Phone Lock</h3>
              <ChevronRight size={18} aria-hidden="true" />
            </div>
            <p>
              Schedule Android phone locks that unlock when you recite your set
              ayat or Mushaf page aloud, with Emergency Call always ready.
            </p>
          </Link>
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
