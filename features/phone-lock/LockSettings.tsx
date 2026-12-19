"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  PhoneCall,
  Play,
  Plus,
  ShieldAlert,
  Smartphone,
  Trash2,
} from "lucide-react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { getAndroidBridge, triggerEmergencyCall } from "./bridge";
import { usePhoneLock } from "./LockHost";
import {
  ALL_DAYS,
  DAY_LABELS,
  describeLockTarget,
  LOCK_PRAYER_LABELS,
  LOCK_PRAYERS,
  resolveScheduleTime,
  type LockPrayerKey,
  type LockSchedule,
} from "./model";
import s from "./PhoneLock.module.css";

const AYAT_PRESETS = [3, 5, 7, 10] as const;
const EMERGENCY_PRESETS = ["999", "112", "911"] as const;

function dayText(dayOffset: number) {
  if (dayOffset === 0) return "today";
  if (dayOffset === 1) return "tomorrow";
  return `in ${dayOffset} days`;
}

export function LockSettings() {
  const {
    settings,
    save,
    nextLock,
    prayerTimes,
    position,
    isAndroid,
    permissions,
    startPreviewLock,
    startActiveLock,
  } = usePhoneLock();

  const [newKind, setNewKind] = useState<"time" | "prayer">("time");
  const [newLabel, setNewLabel] = useState("");
  const [newTime, setNewTime] = useState("21:00");
  const [newPrayer, setNewPrayer] = useState<LockPrayerKey>("subuh");
  const [newOffset, setNewOffset] = useState(5);

  const bridge = getAndroidBridge();
  const targetSummary = describeLockTarget(settings.target, position);
  const hasPrayerTimes = Boolean(prayerTimes.subuh);

  const updateTarget = (patch: Partial<typeof settings.target>) => {
    save({
      ...settings,
      target: { ...settings.target, ...patch },
    });
  };

  const toggleSchedule = (id: string) => {
    save({
      ...settings,
      schedules: settings.schedules.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item,
      ),
    });
  };

  const toggleScheduleDay = (id: string, day: number) => {
    save({
      ...settings,
      schedules: settings.schedules.map((item) => {
        if (item.id !== id) return item;
        const exists = item.days.includes(day);
        const nextDays = exists
          ? item.days.filter((d) => d !== day)
          : [...item.days, day].sort((a, b) => a - b);
        if (!nextDays.length) return item;
        return { ...item, days: nextDays };
      }),
    });
  };

  const removeSchedule = (id: string) => {
    save({
      ...settings,
      schedules: settings.schedules.filter((item) => item.id !== id),
    });
  };

  const addSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `lock-${Date.now().toString(36)}`;
    const label =
      newLabel.trim() ||
      (newKind === "prayer"
        ? `After ${LOCK_PRAYER_LABELS[newPrayer]}`
        : `Lock at ${newTime}`);
    const entry: LockSchedule = {
      id,
      label,
      enabled: true,
      kind: newKind,
      time: newTime,
      prayer: newKind === "prayer" ? newPrayer : undefined,
      offsetMinutes: newKind === "prayer" ? newOffset : undefined,
      days: [...ALL_DAYS],
    };
    save({
      ...settings,
      enabled: true,
      schedules: [...settings.schedules, entry],
    });
    setNewLabel("");
  };

  return (
    <>
      <div className={s.head}>
        <div>
          <h1>Recitation Phone Lock</h1>
          <p>
            Schedule times for your Android phone to lock until you recite your
            chosen ayat or Mushaf page aloud. Emergency Call always stays one
            tap away.
          </p>
        </div>
      </div>

      <section className={s.hero} aria-label="Phone lock status">
        <div className={s.heroMeta}>
          <span className={s.heroEyebrow}>
            <Lock size={14} aria-hidden="true" />
            {settings.enabled ? "Lock schedule active" : "Lock schedule paused"}
          </span>
          <h2 className={s.heroTitle}>
            {settings.enabled && nextLock
              ? `Next lock: ${nextLock.time} ${dayText(nextLock.dayOffset)} (${nextLock.label})`
              : settings.enabled
                ? "Enable at least one schedule below"
                : "Turn on Phone Lock to arm your schedule"}
          </h2>
          <p className={s.heroSub}>Unlock requirement: {targetSummary}</p>
        </div>

        <div className={s.heroActions}>
          <button
            type="button"
            className={s.masterBtn}
            aria-pressed={settings.enabled}
            onClick={() => save({ ...settings, enabled: !settings.enabled })}
          >
            <Lock size={15} aria-hidden="true" />
            {settings.enabled ? "Phone Lock On" : "Phone Lock Off"}
          </button>
          <button
            type="button"
            className={s.previewBtn}
            onClick={() =>
              isAndroid
                ? startActiveLock("Manual Recitation Lock")
                : startPreviewLock("Recitation Lock Preview")
            }
          >
            <Play size={15} aria-hidden="true" />
            {isAndroid ? "Lock phone now" : "Preview lock screen"}
          </button>
        </div>
      </section>

      <div className={s.grid}>
        <div className={s.stack}>
          {/* 1. Schedules */}
          <article className="box">
            <div className={s.cardHead}>
              <h2>
                <Clock size={18} aria-hidden="true" /> Lock schedules
              </h2>
              <small>
                {settings.schedules.filter((x) => x.enabled).length} active
              </small>
            </div>
            <p>
              Choose exact times or link locks to daily JAKIM prayer times. On
              Android, enabled schedules sync automatically to exact alarms.
            </p>

            <div className={s.scheduleList}>
              {settings.schedules.map((item) => {
                const resolved = resolveScheduleTime(item, prayerTimes);
                return (
                  <div className={s.scheduleRow} key={item.id}>
                    <div className={s.scheduleTop}>
                      <div className={s.scheduleInfo}>
                        <span className={s.scheduleTime}>
                          {resolved ?? "Set prayer area"}
                        </span>
                        <strong>{item.label}</strong>
                        <small>
                          {item.kind === "prayer" && item.prayer
                            ? `${LOCK_PRAYER_LABELS[item.prayer]}${
                                item.offsetMinutes
                                  ? ` + ${item.offsetMinutes} min`
                                  : " time"
                              }`
                            : "Daily clock schedule"}
                        </small>
                      </div>

                      <div className={s.scheduleControls}>
                        <button
                          type="button"
                          aria-pressed={item.enabled}
                          onClick={() => toggleSchedule(item.id)}
                        >
                          {item.enabled ? "On" : "Off"}
                        </button>
                        <button
                          type="button"
                          className={s.deleteBtn}
                          aria-label={`Remove ${item.label}`}
                          onClick={() => removeSchedule(item.id)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className={s.dayRow} role="group" aria-label={`Days for ${item.label}`}>
                      {DAY_LABELS.map((dayName, dayIdx) => (
                        <button
                          key={dayName}
                          type="button"
                          className={s.dayBtn}
                          aria-pressed={item.days.includes(dayIdx)}
                          onClick={() => toggleScheduleDay(item.id, dayIdx)}
                        >
                          {dayName}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <form className={s.addForm} onSubmit={addSchedule}>
              <h3>Add a lock time</h3>
              <div className={s.segment} role="group" aria-label="Schedule type">
                <button
                  type="button"
                  aria-pressed={newKind === "time"}
                  onClick={() => setNewKind("time")}
                >
                  Clock time
                </button>
                <button
                  type="button"
                  aria-pressed={newKind === "prayer"}
                  onClick={() => setNewKind("prayer")}
                >
                  After prayer time
                </button>
              </div>

              <label>
                Label
                <input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder={
                    newKind === "prayer"
                      ? "e.g. After Subuh"
                      : "e.g. Night Quran"
                  }
                  maxLength={48}
                />
              </label>

              {newKind === "time" ? (
                <label>
                  Lock time
                  <input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    required
                  />
                </label>
              ) : (
                <div className={s.formRow}>
                  <label>
                    Prayer
                    <select
                      value={newPrayer}
                      onChange={(e) =>
                        setNewPrayer(e.target.value as LockPrayerKey)
                      }
                    >
                      {LOCK_PRAYERS.map((p) => (
                        <option key={p} value={p}>
                          {LOCK_PRAYER_LABELS[p]}
                          {prayerTimes[p] ? ` (${prayerTimes[p]})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Delay after prayer
                    <select
                      value={newOffset}
                      onChange={(e) => setNewOffset(Number(e.target.value))}
                    >
                      {[0, 5, 10, 15, 20, 30].map((m) => (
                        <option key={m} value={m}>
                          {m === 0 ? "At prayer time" : `${m} minutes after`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {newKind === "prayer" && !hasPrayerTimes && (
                <small>
                  Choose your prayer area on the{" "}
                  <Link href="/prayer-times">Prayer page</Link> so prayer-linked
                  locks know your local JAKIM times.
                </small>
              )}

              <button type="submit">
                <Plus size={15} aria-hidden="true" />
                Add lock schedule
              </button>
            </form>
          </article>
        </div>

        <div className={s.stack}>
          {/* 2. Recitation unlock target */}
          <article className="box">
            <div className={s.cardHead}>
              <h2>
                <BookOpen size={18} aria-hidden="true" /> Recitation to unlock
              </h2>
            </div>
            <p>
              Decide whether unlocking requires a number of ayat or a full
              Madani Mushaf page.
            </p>

            <div className={s.segment} role="group" aria-label="Unlock unit">
              <button
                type="button"
                aria-pressed={settings.target.unit === "ayat"}
                onClick={() => updateTarget({ unit: "ayat", count: 5 })}
              >
                Number of ayat
              </button>
              <button
                type="button"
                aria-pressed={settings.target.unit === "page"}
                onClick={() => updateTarget({ unit: "page", count: 1 })}
              >
                Mushaf page
              </button>
            </div>

            {settings.target.unit === "ayat" ? (
              <>
                <div className={s.chips} role="group" aria-label="Ayat count presets">
                  {AYAT_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={s.chip}
                      aria-pressed={settings.target.count === n}
                      onClick={() => updateTarget({ count: n })}
                    >
                      {n} ayat
                    </button>
                  ))}
                </div>
                <label>
                  Custom ayat count (1–20)
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={settings.target.count}
                    onChange={(e) =>
                      updateTarget({
                        count: Math.max(
                          1,
                          Math.min(20, Number(e.target.value) || 1),
                        ),
                      })
                    }
                  />
                </label>
              </>
            ) : (
              <div className={s.chips} role="group" aria-label="Mushaf page count">
                {[1, 2].map((pages) => (
                  <button
                    key={pages}
                    type="button"
                    className={s.chip}
                    aria-pressed={settings.target.count === pages}
                    onClick={() => updateTarget({ count: pages })}
                  >
                    {pages} {pages === 1 ? "Mushaf page" : "Mushaf pages"}
                  </button>
                ))}
              </div>
            )}

            <div className={s.segment} role="group" aria-label="Passage source">
              <button
                type="button"
                aria-pressed={settings.target.source === "progress"}
                onClick={() => updateTarget({ source: "progress" })}
              >
                Continue my progress
              </button>
              <button
                type="button"
                aria-pressed={settings.target.source === "surah"}
                onClick={() => updateTarget({ source: "surah" })}
              >
                Choose a surah
              </button>
            </div>

            {settings.target.source === "surah" && (
              <label>
                Starting surah
                <select
                  value={settings.target.chapter}
                  onChange={(e) =>
                    updateTarget({
                      chapter: Number(e.target.value),
                      verse: 1,
                    })
                  }
                >
                  {chapterCatalog.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.id}. {ch.name} ({ch.verseCount} ayat)
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className={s.previewPill}>
              <strong>Next unlock passage</strong>
              <span>{targetSummary}</span>
              <small>
                {settings.target.source === "progress"
                  ? "Completing the lock automatically saves your new reading position and logs your Daily Goals."
                  : "Always recites from your selected surah and logs completed ayat."}
              </small>
            </div>
          </article>

          {/* 3. Emergency Call */}
          <article className="box">
            <div className={s.cardHead}>
              <h2>
                <ShieldAlert size={18} aria-hidden="true" /> Emergency Call
              </h2>
            </div>
            <p>
              The lock screen always displays a high-contrast Emergency Call
              button so you can place urgent calls immediately without
              reciting.
            </p>
            <div className={s.chips} role="group" aria-label="Emergency number presets">
              {EMERGENCY_PRESETS.map((num) => (
                <button
                  key={num}
                  type="button"
                  className={s.chip}
                  aria-pressed={settings.emergencyNumber === num}
                  onClick={() => save({ ...settings, emergencyNumber: num })}
                >
                  {num}
                </button>
              ))}
            </div>
            <label>
              Emergency number
              <input
                type="tel"
                value={settings.emergencyNumber}
                onChange={(e) =>
                  save({ ...settings, emergencyNumber: e.target.value })
                }
                maxLength={16}
                placeholder="999"
              />
            </label>

            <div className={s.emergencyPreview}>
              <span>Lock screen button preview:</span>
              <button
                type="button"
                className={s.emergencyCallInline}
                onClick={() => triggerEmergencyCall(settings.emergencyNumber)}
              >
                <PhoneCall size={15} aria-hidden="true" />
                Emergency Call ({settings.emergencyNumber})
              </button>
            </div>
          </article>

          {/* 4. Android App Lock Permissions / Companion Info */}
          <article className="box">
            <div className={s.cardHead}>
              <h2>
                <Smartphone size={18} aria-hidden="true" /> Android Phone Lock
              </h2>
              <span className={s.permBadge}>
                {isAndroid ? "Android app connected" : "Web preview"}
              </span>
            </div>

            {isAndroid && permissions ? (
              <>
                <p>
                  Grant these Android permissions so myMuslim can lock over
                  other apps at your scheduled times and hear your recitation.
                </p>
                <div className={s.permList}>
                  <div className={s.permRow}>
                    <span>Display over other apps</span>
                    {permissions.overlay ? (
                      <span className={s.permBadge}>
                        <CheckCircle2 size={15} /> Granted
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => bridge?.requestOverlayPermission?.()}
                      >
                        Allow
                      </button>
                    )}
                  </div>
                  <div className={s.permRow}>
                    <span>Exact lock alarms</span>
                    {permissions.exactAlarm ? (
                      <span className={s.permBadge}>
                        <CheckCircle2 size={15} /> Granted
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => bridge?.requestExactAlarmPermission?.()}
                      >
                        Allow
                      </button>
                    )}
                  </div>
                  <div className={s.permRow}>
                    <span>Microphone (Arabic voice)</span>
                    {permissions.mic ? (
                      <span className={s.permBadge}>
                        <CheckCircle2 size={15} /> Granted
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => bridge?.requestMicPermission?.()}
                      >
                        Allow
                      </button>
                    )}
                  </div>
                  <div className={s.permRow}>
                    <span>Background battery access</span>
                    {permissions.batteryIgnored ? (
                      <span className={s.permBadge}>
                        <CheckCircle2 size={15} /> Granted
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          bridge?.requestBatteryOptimizationExemption?.()
                        }
                      >
                        Allow
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                <p>
                  You can configure every schedule, target passage, and test the
                  full-screen recitation unlock right here in your browser.
                </p>
                <p>
                  For OS-level phone locking over other apps on Android, install
                  the bundled native Android wrapper in <code>android/</code>{" "}
                  (Kotlin + exact alarms + full-screen lock overlay + native
                  Arabic speech + Emergency Call dialer).
                </p>
              </>
            )}
          </article>
        </div>
      </div>
    </>
  );
}
