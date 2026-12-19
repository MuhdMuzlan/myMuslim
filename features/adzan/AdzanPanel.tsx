"use client";

import { useState, useEffect } from "react";
import {
  Bell,
  Volume2,
  VolumeX,
  ChevronRight,
  Download,
  Moon,
  Check,
} from "lucide-react";
import { useAlerts } from "../notifications/Notifications";
import { useAccount } from "../account/Session";
import {
  ADZAN_PRAYERS,
  labels,
  type AdzanSound,
  type Recording,
  type AdzanSettings,
} from "./model";
import { useAdzan } from "./AdzanHost";
import s from "./Adzan.module.css";

function SoundOptions() {
  return (
    <>
      {Object.entries(labels).map(([id, name]) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </>
  );
}

function QuietHours({
  quiet,
  apply,
}: {
  quiet: AdzanSettings["quiet"];
  apply: (q: AdzanSettings["quiet"]) => void;
}) {
  const [start, from] = useState(quiet?.start ?? "22:00");
  const [end, to] = useState(quiet?.end ?? "06:00");
  useEffect(() => {
    from(quiet?.start ?? "22:00");
    to(quiet?.end ?? "06:00");
  }, [quiet?.start, quiet?.end]);
  const valid = !!start && !!end && start !== end;
  return (
    <details className={s.detail}>
      <summary>
        <Moon size={16} /> Quiet hours{" "}
        <span>{quiet ? quiet.start + " – " + quiet.end : "Off"}</span>
      </summary>
      <p className={s.sub}>
        Pause prayer reminders during these hours in Malaysia time. Other group
        alerts keep their own settings.
      </p>
      <div className={s.grid}>
        <label className={s.field}>
          From
          <input
            type="time"
            value={start}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <label className={s.field}>
          Until
          <input type="time" value={end} onChange={(e) => to(e.target.value)} />
        </label>
      </div>
      {!valid && <small role="alert">Choose two different times.</small>}
      <div className={s.actions}>
        <button
          className={s.testBtn}
          disabled={!valid || (quiet?.start === start && quiet.end === end)}
          onClick={() => apply({ start, end })}
        >
          {quiet?.start === start && quiet.end === end
            ? "Saved"
            : "Save quiet hours"}
        </button>
        {quiet && (
          <button className={s.pushBtn} onClick={() => apply(null)}>
            Turn off
          </button>
        )}
      </div>
    </details>
  );
}

function Downloads() {
  const { offline, download } = useAdzan();
  const [busy, setBusy] = useState<Recording>();
  const [message, set] = useState("");
  async function toggle(id: Recording) {
    const add = !offline[id];
    setBusy(id);
    set("");
    try {
      await download(id, add);
      set(
        labels[id] +
          (add ? " saved on this device." : " removed from this device."),
      );
    } catch {
      set("Storage or network unavailable. Retry or choose the offline chime.");
    } finally {
      setBusy(undefined);
    }
  }
  return (
    <details className={s.detail}>
      <summary>
        <Download size={16} />
        Offline audio
        <span>{Object.values(offline).filter(Boolean).length} / 2</span>
      </summary>
      <p className={s.sub}>
        Save recordings from AlAdhan for this browser. The soft chime works
        offline without a download. Reminders also need a saved timetable.
      </p>
      {(["makkah", "madinah"] as const).map((id) => (
        <div className={s.pair} key={id}>
          <span>
            {labels[id]}
            <small>
              {offline[id]
                ? "Saved · " + (offline[id]!.size / 1e6).toFixed(1) + " MB"
                : id === "makkah"
                  ? "3.4 MB"
                  : "3.8 MB"}
            </small>
          </span>
          <button
            disabled={!!busy}
            aria-label={(offline[id] ? "Remove " : "Download ") + labels[id]}
            onClick={() => toggle(id)}
          >
            {busy === id ? "Working…" : offline[id] ? "Remove" : "Download"}
          </button>
        </div>
      ))}
      <small role="status">{message}</small>
    </details>
  );
}

export function AdzanPanel() {
  const {
    settings,
    save,
    playing,
    mutedToday,
    testPlay,
    active,
    muteToday,
    resume,
    next,
    schedule,
    quietNow,
    result,
  } = useAdzan();
  const alerts = useAlerts();
  const { profile } = useAccount();
  const enabled = settings.enabled;
  const selected = ADZAN_PRAYERS.filter((p) => settings.prayers[p.key]);
  const update = (patch: Partial<AdzanSettings>) =>
    save({ ...settings, ...patch });
  const status = !enabled
    ? "Reminders off"
    : mutedToday
      ? "Muted today"
      : !selected.length
        ? "No prayers selected"
        : quietNow
          ? "Quiet hours active"
          : next
            ? "Next reminder"
            : "No scheduled reminder";
  const push = !profile
    ? "Sign in required"
    : alerts.checking
      ? "Checking…"
      : alerts.failed
        ? "Check connection"
        : !alerts.prayerOn
          ? "Off"
          : !enabled || mutedToday || !selected.length
            ? "Paused"
            : "On";
  return (
    <article className={"box " + s.panel} aria-labelledby="adzan-heading">
      <div className={s.header}>
        <div>
          <h3 id="adzan-heading">Adzan reminders</h3>
          <p className={s.sub}>Malaysia time · {schedule}</p>
        </div>
        <button
          className={s.toggle}
          aria-label="Adzan reminders"
          aria-pressed={enabled}
          onClick={() => update({ enabled: !enabled })}
        >
          {enabled ? "On" : "Off"}
        </button>
      </div>
      <div className={s.summary} role="status">
        <small>{status}</small>
        {next && (
          <>
            <strong>
              {next.prayer} · {next.time}
            </strong>
            <small>
              {new Intl.DateTimeFormat("en-MY", {
                day: "numeric",
                month: "short",
                timeZone: "Asia/Kuala_Lumpur",
              }).format(new Date(next.date + "T12:00:00+08:00"))}{" "}
              · {labels[next.sound]}
              {settings.leadMinutes
                ? " · " + settings.leadMinutes + " min early"
                : ""}
            </small>
          </>
        )}
        <div className={s.pair}>
          <span>In-app reminders</span>
          <b>
            {!enabled
              ? "Off"
              : mutedToday || quietNow
                ? "Muted"
                : !selected.length
                  ? "Off"
                  : !next
                    ? "Check schedule"
                    : "On"}
          </b>
        </div>
        <div className={s.pair}>
          <span>Background alerts</span>
          <b>{push}</b>
        </div>
      </div>
      <p className={s.sub}>
        Keep the app open for audio. Your browser may require a tap to play.
        Background alerts show a notification you can open.
      </p>
      <div className={s.actions}>
        <button className={s.testBtn} onClick={() => testPlay()}>
          {playing || active?.isTest ? (
            <VolumeX size={16} />
          ) : (
            <Volume2 size={16} />
          )}
          {playing
            ? "Stop Adzan"
            : active?.isTest
              ? "Dismiss preview"
              : settings.sound === "silent"
                ? "Test banner"
                : "Test Adzan"}
        </button>
        {enabled && (
          <button
            className={s.pushBtn}
            onClick={mutedToday ? resume : muteToday}
          >
            {mutedToday ? "Resume today" : "Mute today"}
          </button>
        )}
      </div>
      {result && <small role="status">{result}</small>}
      <div className={s.section}>
        <span className={s.label}>Prayers · {selected.length} of 5</span>
        <div className={s.pills} role="group" aria-label="Adzan prayers">
          {ADZAN_PRAYERS.map(({ key, label }) => (
            <button
              key={key}
              aria-pressed={settings.prayers[key]}
              onClick={() =>
                update({
                  prayers: {
                    ...settings.prayers,
                    [key]: !settings.prayers[key],
                  },
                })
              }
            >
              {settings.prayers[key] && <Check size={13} aria-hidden />}
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={s.grid}>
        <label className={s.field}>
          Default sound
          <select
            value={settings.sound}
            onChange={(e) => update({ sound: e.target.value as AdzanSound })}
          >
            <SoundOptions />
          </select>
        </label>
        <label className={s.field}>
          Reminder timing
          <select
            value={settings.leadMinutes}
            onChange={(e) =>
              update({ leadMinutes: Number(e.target.value) as 0 | 5 | 10 })
            }
          >
            {[0, 5, 10].map((m) => (
              <option key={m} value={m}>
                {m ? m + " min before" : "At prayer time"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={s.volume}>
        Volume · {Math.round(settings.volume * 100)}%
        <input
          type="range"
          min={0.2}
          max={1}
          step={0.1}
          value={settings.volume}
          onChange={(e) => update({ volume: Number(e.target.value) })}
        />
      </label>
      <label className={s.gradual}>
        <input
          type="checkbox"
          checked={settings.gradual}
          onChange={(e) => update({ gradual: e.target.checked })}
        />
        Fade in recordings over 8 seconds
      </label>
      <details className={s.detail}>
        <summary>
          <Volume2 size={16} />
          Prayer sounds<span>{Object.keys(settings.sounds).length} custom</span>
        </summary>
        <p className={s.sub}>
          Choose a different recording for Subuh or any prayer. Banner only
          keeps the in-app reminder silent.
        </p>
        {ADZAN_PRAYERS.map(({ key, label }) => (
          <div className={s.pair} key={key}>
            <label className={s.field}>
              {label}
              <select
                value={settings.sounds[key] ?? ""}
                onChange={(e) => {
                  const sounds = { ...settings.sounds };
                  if (e.target.value)
                    sounds[key] = e.target.value as AdzanSound;
                  else delete sounds[key];
                  update({ sounds });
                }}
              >
                <option value="">Use default</option>
                <SoundOptions />
              </select>
            </label>
            <button
              aria-label={"Preview " + label}
              onClick={() =>
                testPlay(settings.sounds[key] ?? settings.sound, key)
              }
            >
              {active?.isTest && active.previewKey === key ? "Stop" : "Test"}
            </button>
          </div>
        ))}
      </details>
      <QuietHours quiet={settings.quiet} apply={(quiet) => update({ quiet })} />
      <Downloads />
      <details className={s.detail}>
        <summary>
          <Bell size={16} />
          Device check
        </summary>
        <div className={s.pair}>
          Prayer area<span>{schedule}</span>
        </div>
        <div className={s.pair}>
          Notifications<span>{alerts.permission}</span>
        </div>
        <p className={s.sub}>{alerts.guidance}</p>
        <p className={s.sub}>
          Use Test Adzan to check sound. Check your phone’s volume and Focus
          settings if you hear nothing.
        </p>
      </details>
      <button className={s.pushBtn} onClick={alerts.open}>
        <Bell size={16} />
        {!profile
          ? "Sign in for background alerts"
          : "Manage background alerts"}
        <ChevronRight size={16} />
      </button>
    </article>
  );
}
