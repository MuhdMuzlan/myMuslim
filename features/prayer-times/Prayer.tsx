"use client";
import { useAccount } from "../account/Session";
import { useEffect, useState, useRef } from "react";
import {
  Bell,
  BellOff,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  CloudSun,
  MapPin,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Undo2,
} from "lucide-react";
import { useAlerts } from "../notifications/Notifications";
import { useSaved } from "../useSaved";
import { Popup } from "@/components/Popup";
import { places } from "./places";
import {
  entry,
  names,
  upcoming,
  type Day,
  type Entry,
  type Log,
} from "./schedule";
const icons = [Sunrise, Sun, Sun, CloudSun, Sunset, Moon];

type Location = { zone: string; area: string };
const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kuala_Lumpur",
  dateStyle: "short",
  timeStyle: "short",
});
export function usePrayer() {
  const [location, select] = useSaved<Location | null>("location", null);
  const place = places.find(
    (x) => x.zone === location?.zone && x.area === location.area,
  );
  const zone = place?.zone;
  const [now, tick] = useState("");
  const [data, update] = useState<{ zone: string; days: Day[] }>();
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const refresh = () => tick(clock.format(new Date()));
    refresh();
    const id = setInterval(refresh, 10000);
    const reconnect = () => retry((n) => n + 1);
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const [date, time] = now.split(" ");
  useEffect(() => {
    if (!date || !zone) return;
    const controller = new AbortController();
    fail(false);
    fetch("/api/prayer-times?zone=" + zone, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const result = await r.json();
        if (
          result.zone !== zone ||
          !result.days.some((d: Day) => d.date === date)
        )
          throw Error();
        if (!controller.signal.aborted) update(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [zone, date, attempt]);
  const days = data && data.zone === zone ? data.days : [];
  const today = days.find((d) => d.date === date);
  const next = upcoming(days, date, time);
  const [log, save] = useSaved<Log>("solat-" + date, {});
  const count = Object.values(log).filter(Boolean).length;
  return {
    zone,
    place,
    select,
    date,
    time,
    today,
    days,
    next,
    log,
    save,
    count,
    error,
    retry: () => retry((n) => n + 1),
  };
}
export type Schedule = ReturnType<typeof usePrayer>;
export function Zone({ p }: { p: Schedule }) {
  const [query, search] = useState("");
  const results = places.filter((x) =>
    (x.area + " " + x.state + " " + x.zone)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="zone">
      <Popup
        title="Choose your prayer area"
        label={
          <>
            <MapPin size={16} />
            {p.place ? p.place.area + " · " + p.zone : "Choose your area"}
            <ChevronDown size={15} />
          </>
        }
      >
        <p>
          Choose your district to set your timetable. Manage prayer alerts
          separately.
        </p>
        <label>
          District, state or JAKIM code
          <input
            type="search"
            value={query}
            placeholder="e.g. Shah Alam"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="places">
          {results.map((x, i) => (
            <button
              key={x.zone + i}
              aria-pressed={p.zone === x.zone && p.place?.area === x.area}
              onClick={(e) => {
                p.select({ area: x.area, zone: x.zone });
                search("");
                e.currentTarget.closest("dialog")?.close();
              }}
            >
              <span>
                {x.area}
                <small>{x.state}</small>
              </span>
              {x.zone}
            </button>
          ))}
          {!results.length && (
            <p>No matching areas. Try your state or zone code.</p>
          )}
        </div>
      </Popup>
    </div>
  );
}
export function Prayer({ p }: { p: Schedule }) {
  const [hidden, hide] = useSaved("hidePrayerTotals", false);
  const [edit, choose] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [last, undo] = useState("");
  const current = entry(p.log[edit]);
  function change(name: string, value: Entry | null) {
    p.save({ ...p.log, [name]: value ?? 0 });
    undo(value ? name : "");
  }
  useEffect(() => {
    undo("");
    dialog.current?.close();
  }, [p.date]);
  return (
    <div className="prayers">
      <div className="row">
        <h3>Daily prayers</h3>
        <div className="tally">
          {!hidden && <b>{p.count}/5 complete</b>}
          <button
            aria-label={hidden ? "Show prayer log" : "Hide prayer log"}
            onClick={() => hide(!hidden)}
          >
            {hidden ? <Eye size={16} /> : <EyeOff size={16} />}
          </button>
        </div>
      </div>
      <div className="times">
        {names.map((name, i) => {
          const Icon = icons[i],
            status = entry(p.log[name]);
          if (i === 1) return null;
          return (
            <button
              key={name}
              className={p.next?.index === i ? "next" : ""}
              disabled={hidden || !p.date || !p.place}
              aria-label={
                name +
                " " +
                (p.today?.times[i] || "") +
                (hidden
                  ? " · Log hidden"
                  : !p.place
                    ? " · Choose your district first"
                    : status
                      ? " · Edit completion"
                      : " · Mark complete")
              }
              aria-pressed={hidden ? undefined : !!status}
              onClick={() => {
                if (status) {
                  choose(name);
                  dialog.current?.showModal();
                } else change(name, { timing: "unspecified", jemaah: false });
              }}
            >
              <Icon size={21} />
              <span>{name}</span>
              <strong>{p.today?.times[i] ?? "–:–"}</strong>
              <i>{!hidden && status && <Check size={14} strokeWidth={3} />}</i>
            </button>
          );
        })}
      </div>
      <div className="logline" role="status">
        {hidden ? (
          <button onClick={() => hide(false)}>Log hidden · Show</button>
        ) : last && entry(p.log[last]) ? (
          <>
            <span>{last} recorded</span>
            <button
              onClick={() => {
                choose(last);
                dialog.current?.showModal();
              }}
            >
              Details
            </button>
            <button onClick={() => change(last, null)}>
              <Undo2 size={14} />
              Undo
            </button>
          </>
        ) : (
          <small>
            {!p.place
              ? "Choose your district above to start recording prayers."
              : "Tap to mark complete. Tap again to edit."}
          </small>
        )}
      </div>
      <dialog ref={dialog} aria-label="Prayer details">
        <form
          key={edit + JSON.stringify(current)}
          method="dialog"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            change(edit, {
              timing: form.get("timing") as Entry["timing"],
              jemaah: form.has("jemaah"),
            });
            dialog.current?.close();
          }}
        >
          <div className="row">
            <h2>{edit} details</h2>
            <button type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
          </div>
          <label>
            Timing
            <select name="timing" defaultValue={current?.timing}>
              <option value="unspecified">Unspecified</option>
              <option value="onTime">On time</option>
              <option value="qada">Qada</option>
            </select>
          </label>
          <label className="checkline">
            <input
              type="checkbox"
              name="jemaah"
              defaultChecked={current?.jemaah}
            />
            Prayed in congregation (Jemaah)
          </label>
          <div className="row">
            <button
              type="button"
              onClick={() => {
                change(edit, null);
                dialog.current?.close();
              }}
            >
              Undo completion
            </button>
            <button>Save details</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
export function PrayerBanner({ p }: { p: Schedule }) {
  const n = p.next;
  const { profile: alertProfile } = useAccount();
  const alerts = useAlerts();
  const enabled = alerts.prayerOn && !!p.zone;
  const BellIcon = enabled ? Bell : BellOff;
  return (
    <>
      <div className="panorama">
        <div className="sky-copy">
          {!p.place ? (
            <>
              <small>Waktu Solat</small>
              <h3>Set your prayer times</h3>
              <p>Choose your district for local JAKIM times.</p>
            </>
          ) : n ? (
            <>
              <small>Next prayer{n.index < 0 ? " · Tomorrow" : ""}</small>
              <h3>
                {n.name} <span>{n.at}</span>
              </h3>
              <p>
                In{" "}
                {n.remaining >= 60 ? Math.floor(n.remaining / 60) + " hr " : ""}
                {n.remaining % 60} min · MYT
              </p>
            </>
          ) : p.error ? (
            <button onClick={p.retry}>Times unavailable · Retry</button>
          ) : (
            <p>{p.today ? "Next day unavailable" : "Checking prayer times…"}</p>
          )}
          <Zone p={p} />
        </div>
      </div>
      {p.place && (
        <button className="prayer-alert" onClick={alerts.open}>
          <BellIcon size={17} />
          <span>
            {alerts.checking
              ? "Checking prayer alerts…"
              : alerts.failed
                ? "Prayer alerts · Unable to check"
                : enabled
                  ? "Push subscribed · " + p.zone
                  : alertProfile
                    ? "Background alerts off"
                    : "Background alerts · Sign in"}
            {enabled && n && alerts.quiet(n.at) && (
              <small>{n.name} muted during quiet hours</small>
            )}
          </span>
          <strong>
            {alerts.failed
              ? "Retry"
              : enabled
                ? "Manage"
                : alertProfile
                  ? "Set up"
                  : "Details"}
          </strong>
        </button>
      )}
    </>
  );
}
