"use client";

import { Bell, Volume2, VolumeX } from "lucide-react";
import { useAlerts } from "../notifications/Notifications";
import { ADZAN_PRAYERS, type AdzanSound } from "./model";
import { useAdzan } from "./AdzanHost";
import s from "./Adzan.module.css";

const SOUNDS: readonly { id: AdzanSound; label: string }[] = [
  { id: "makkah", label: "Makkah Adzan" },
  { id: "madinah", label: "Madinah Adzan" },
  { id: "chime", label: "Soft chime (offline)" },
];

const LEADS: readonly (0 | 5 | 10)[] = [0, 5, 10];

export function AdzanPanel() {
  const { settings, save, playing, mutedToday, testPlay } = useAdzan();
  const alerts = useAlerts();

  return (
    <article className={"box " + s.panel} aria-labelledby="adzan-heading">
      <div className={s.header}>
        <div>
          <h3 id="adzan-heading">Adzan reminder</h3>
          <p className={s.sub}>
            Plays Adzan automatically while the app is open, and syncs with Web
            Push alerts when closed.
          </p>
        </div>
        <button
          type="button"
          className={s.toggle}
          aria-pressed={settings.enabled}
          onClick={() => save({ ...settings, enabled: !settings.enabled })}
        >
          {settings.enabled ? "On" : "Off"}
        </button>
      </div>

      {mutedToday && (
        <p className={s.mutedNote} role="status">
          In-app Adzan is muted for the rest of today.
        </p>
      )}

      <div className={s.section}>
        <span className={s.label}>Prayers</span>
        <div className={s.pills} role="group" aria-label="Adzan prayers">
          {ADZAN_PRAYERS.map((p) => {
            const on = settings.prayers[p.key];
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={on}
                disabled={!settings.enabled}
                onClick={() =>
                  save({
                    ...settings,
                    prayers: { ...settings.prayers, [p.key]: !on },
                  })
                }
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={s.grid}>
        <label className={s.field}>
          <span>Adzan audio</span>
          <select
            value={settings.sound}
            disabled={!settings.enabled}
            onChange={(e) =>
              save({ ...settings, sound: e.target.value as AdzanSound })
            }
          >
            {SOUNDS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className={s.field}>
          <span>Reminder timing</span>
          <select
            value={settings.leadMinutes}
            disabled={!settings.enabled}
            onChange={(e) =>
              save({
                ...settings,
                leadMinutes: Number(e.target.value) as 0 | 5 | 10,
              })
            }
          >
            {LEADS.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? "At prayer time" : `${m} min before`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className={s.volume}>
        <span>Volume · {Math.round(settings.volume * 100)}%</span>
        <input
          type="range"
          min={0.2}
          max={1}
          step={0.1}
          value={settings.volume}
          disabled={!settings.enabled}
          onChange={(e) =>
            save({ ...settings, volume: Number(e.target.value) })
          }
        />
      </label>

      <div className={s.actions}>
        <button type="button" className={s.testBtn} onClick={testPlay}>
          {playing ? (
            <>
              <VolumeX size={16} aria-hidden="true" />
              Stop Adzan
            </>
          ) : (
            <>
              <Volume2 size={16} aria-hidden="true" />
              Test Adzan
            </>
          )}
        </button>

        <button
          type="button"
          className={s.pushBtn}
          onClick={() => alerts.open()}
        >
          <Bell size={16} aria-hidden="true" />
          {alerts.active && alerts.prayerOn
            ? "Background push on"
            : "Enable background push"}
        </button>
      </div>
    </article>
  );
}
