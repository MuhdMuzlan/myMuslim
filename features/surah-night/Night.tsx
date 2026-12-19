"use client";
import { useEffect, useRef, useState } from "react";
import {
  MoonStar,
  Check,
  ArrowRight,
  BookOpen,
  Bell,
  X,
  RefreshCw,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { chapterCatalog } from "@/lib/quran-data.json";
import { api } from "../account/storage";
import { useAccount } from "../account/Session";
import { useAlerts } from "../notifications/Notifications";
import { type Night, type Turn, rangeText } from "./model";
import { Planner } from "./Planner";
import { Reading } from "./Reading";
import s from "./Night.module.css";
type Group = {
  name: string;
  id: string;
  owner: string;
  members: { id: string; name: string }[];
};
export function SurahNight({
  group,
  today,
  invite,
  juzOffers,
}: {
  today: HTMLDivElement | null;
  invite: () => void;
  group?: Group | null;
  juzOffers: number;
}) {
  const { profile } = useAccount(),
    alerts = useAlerts();
  const uid = profile?.id,
    owner = !!uid && group?.owner === uid,
    circle = group?.id;
  const [night, set] = useState<Night | null>(),
    [busy, wait] = useState(false),
    [offline, fail] = useState(false),
    [msg, say] = useState("");
  const [selected, select] = useState(0),
    [mode, show] = useState<
      "plan" | "mine" | "read" | "offer" | "sample" | null
    >(null);
  const [next, from] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null),
    panel = useRef<HTMLDivElement>(null),
    serial = useRef(0),
    current = useRef("");
  const turns = night?.turns ?? [],
    offers = turns.filter((t) => uid && t.recipient === uid);
  const t =
    turns.find((a) => a.first === selected) ??
    offers[0] ??
    turns.find((a) => a.reader === uid && !a.done) ??
    turns.find((a) => !a.done && !a.reader) ??
    turns[0];
  const done = turns.filter((t) => t.done).length,
    complete = !!night && done === turns.length;
  const mine = !!t && t.reader === uid,
    active = mine && !t.done && !t.recipient;
  const name = (id: string | null) =>
    group?.members.find((m) => m.id === id)?.name ?? "Member";
  const chapter = night?.chapter ?? 67,
    title = chapterCatalog[chapter - 1].name;
  const task =
    offers[0] ??
    turns.find((a) => a.reader === uid && !a.done && !a.recipient) ??
    turns.find((a) => a.reader === uid && !a.done);
  const pending = juzOffers + offers.length;
  async function load() {
    if (!circle) return;
    const ticket = ++serial.current;
    try {
      const data: Night | null = await api("surah-night", {
        action: "read",
        circle,
      });
      if (serial.current !== ticket) return;
      const key = data ? data.id + data.starts : "";
      if (key !== current.current) {
        select(0);
        show(null);
        current.current = key;
      }
      set(data);
      fail(false);
    } catch {
      if (ticket === serial.current) fail(true);
    }
  }
  useEffect(() => {
    if (!circle) return;
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const id = setInterval(refresh, 12000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      serial.current++;
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [circle]);
  useEffect(() => {
    if (mode) {
      if (!dialog.current?.open) dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [mode]);
  useEffect(() => {
    if ((mode === "offer" || mode === "mine") && !active) {
      show(null);
      say("The turn changed. Check the updated board.");
      requestAnimationFrame(() =>
        panel.current?.closest("section")?.scrollIntoView({ block: "start" }),
      );
    }
  }, [active, mode]);
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => say(""), 5500);
    return () => clearTimeout(timer);
  }, [msg]);
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("family-pending", { detail: pending }),
    );
    return () => {
      window.dispatchEvent(new CustomEvent("family-pending", { detail: 0 }));
    };
  }, [pending]);
  async function send(action: string, extra: object = {}, message = "") {
    if (busy) return;
    wait(true);
    say("");
    serial.current++;
    try {
      await api("surah-night", {
        action,
        circle,
        night: night?.id,
        first: t?.first,
        version: t?.version,
        ...extra,
      });
      if (action !== "mark") show(null);
      say(message);
      if (action === "finish") select(0);
    } catch (e) {
      say((e as Error).message);
    } finally {
      await load();
      wait(false);
    }
  }
  function choose(a: Turn) {
    select(a.first);
    say("");
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      if (matchMedia("(max-width:760px)").matches)
        panel.current?.scrollIntoView({ block: "center" });
    });
  }
  function offer(start: number) {
    select(t.first);
    from(start);
    say("");
    show("offer");
  }
  const disabled = busy || offline;
  const when = night
    ? new Date(night.starts).toLocaleString("en-MY", {
        timeZone: "Asia/Kuala_Lumpur",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      }) + " MYT"
    : "";
  const heading =
    mode === "plan"
      ? "Plan Surah Night"
      : mode === "offer"
        ? "Hand off your turn"
        : mode === "sample"
          ? "Al-Mulk · Preview"
          : title;
  return (
    <section className={s.night} aria-label="Family Surah Night">
      {today &&
        !!night?.notices.length &&
        createPortal(
          <button
            onClick={() =>
              document
                .getElementById("turn-notices")
                ?.scrollIntoView({ block: "center" })
            }
          >
            <MoonStar size={18} />
            <span>
              Family update<b>{title} · Turn reopened</b>
            </span>
            <ArrowRight size={16} />
          </button>,
          today,
        )}
      {today &&
        task &&
        createPortal(
          <button
            onClick={() => {
              if (task.reader === uid && !task.recipient) {
                select(task.first);
                say("");
                show("mine");
              } else {
                choose(task);
                requestAnimationFrame(() =>
                  panel.current?.scrollIntoView({ block: "center" }),
                );
              }
            }}
          >
            <MoonStar size={18} />
            <span>
              {task.recipient === uid
                ? "Review handoff"
                : task.recipient
                  ? "Offer sent"
                  : "Your family turn"}
              <b>
                {title} ·{" "}
                {rangeText(
                  task.offered ?? task.marker ?? task.resume,
                  task.last,
                )}
              </b>
            </span>
            <ArrowRight size={16} />
          </button>,
          today,
        )}
      <div className={s.banner}>
        <div className={s.line}>
          <b>
            <MoonStar size={20} /> Family Surah Night
          </b>
          {circle && (
            <div className={s.tools}>
              <button
                aria-label="Family notification settings"
                onClick={alerts.open}
              >
                <Bell size={17} />{" "}
                {alerts.failed
                  ? "Check alerts"
                  : alerts.checking
                    ? "Alerts…"
                    : alerts.familyOn
                      ? "Alerts on"
                      : "Alerts off"}
              </button>
              <button
                aria-label="Refresh Surah Night"
                disabled={busy}
                onClick={load}
              >
                <RefreshCw size={17} />
              </button>
            </div>
          )}
        </div>
        {group && (
          <div className={s.circle}>
            <span>
              <b>
                {group.name} · {group.members.length}{" "}
                {group.members.length === 1 ? "member" : "members"}
              </b>
              <small>Shared with Family Tadarus</small>
            </span>
            {owner && <button onClick={invite}>Invite family</button>}
          </div>
        )}
        {night ? (
          <>
            <h3>{title}</h3>
            <small>
              {when}
              {night.weekly ? " · Weekly" : ""}
            </small>
            <div className={s.segments} aria-hidden="true">
              {turns.map((a) => (
                <i key={a.first} data-done={a.done} />
              ))}
            </div>
            <div className={s.line}>
              <strong>
                {complete
                  ? "Alhamdulillah · Surah complete"
                  : done + " of " + turns.length + " parts complete"}
              </strong>
              {!complete && (
                <span>
                  {turns.filter((a) => !a.reader && !a.done).length} open
                </span>
              )}
            </div>
          </>
        ) : circle && !offline && night === undefined ? (
          <p>Checking your circle…</p>
        ) : (
          <>
            <h3>One surah, shared turns</h3>
            <p>
              Choose a few ayat each. Read together or pass your turn to a
              relative.
            </p>
            <div className={s.tools}>
              {owner ? (
                <button
                  className={s.gold}
                  disabled={disabled}
                  onClick={() => {
                    say("");
                    show("plan");
                  }}
                >
                  Plan a session <ArrowRight size={16} />
                </button>
              ) : !profile ? (
                <button
                  className={s.gold}
                  onClick={() =>
                    document
                      .querySelector<HTMLButtonElement>(".account > button")
                      ?.click()
                  }
                >
                  Members · Sign in to join
                </button>
              ) : !group ? (
                <Link href="#family-board">Create or join a circle ↓</Link>
              ) : (
                <small>Your circle owner can schedule the first session.</small>
              )}
              <button onClick={() => show("sample")}>
                <BookOpen size={16} /> Preview Al-Mulk
              </button>
            </div>
          </>
        )}
      </div>
      {night?.notices.map((note) => (
        <div
          id={note === night.notices[0] ? "turn-notices" : undefined}
          className={s.notice}
          role="status"
          key={note.id}
        >
          Your circle owner reopened your {title} turn starting at {chapter}:
          {note.first}. Your previous assignment ended.
          <button
            disabled={disabled}
            onClick={() => send("dismiss", { notice: note.id })}
          >
            Dismiss
          </button>
        </div>
      ))}
      {pending > 0 && (
        <div className={s.notice}>
          <b>
            {pending} pending {pending === 1 ? "handoff" : "handoffs"}
          </b>
          {offers.map((o) => (
            <button key={o.first} onClick={() => choose(o)}>
              {title} · {o.offered}–{o.last}
            </button>
          ))}
          {!!juzOffers && (
            <Link href="#family-board">
              View {juzOffers} Tadarus {juzOffers === 1 ? "offer" : "offers"} ↓
            </Link>
          )}
        </div>
      )}
      {offline && (
        <p role="alert">
          Unable to refresh. Changes are paused.{" "}
          <button onClick={load}>Retry</button>
        </p>
      )}
      {msg && !mode && (
        <p role="status" className={s.notice}>
          {msg}
        </p>
      )}
      {night && t && (
        <>
          <div className={s.layout}>
            <div className={s.parts}>
              <h4>Family turns</h4>
              {turns.map((a) => (
                <button
                  key={a.first}
                  aria-pressed={a === t}
                  data-done={a.done}
                  onClick={() => choose(a)}
                >
                  {rangeText(a.first, a.last)}
                  <span>
                    {a.done ? (
                      <>
                        <Check size={14} /> Complete
                      </>
                    ) : a.recipient === uid ? (
                      "Offered to you"
                    ) : a.reader === uid ? (
                      <>
                        <UserRound size={14} /> Mine
                      </>
                    ) : a.reader ? (
                      name(a.reader)
                    ) : (
                      "Open"
                    )}
                  </span>
                </button>
              ))}
            </div>
            <div ref={panel} tabIndex={-1} className={s.panel}>
              <small>
                Part {turns.indexOf(t) + 1} of {turns.length}
              </small>
              <h4>{rangeText(t.first, t.last)}</h4>
              {t.done ? (
                <>
                  <p>✓ Finished together</p>
                  {(mine || owner) && (
                    <button
                      disabled={disabled}
                      onClick={() => send("undo", {}, "Completion undone.")}
                    >
                      Undo completion
                    </button>
                  )}
                </>
              ) : t.recipient === uid ? (
                <>
                  <p>
                    {name(t.reader)} asked you to continue from{" "}
                    <b>
                      {chapter}:{t.offered}
                    </b>{" "}
                    through {chapter}:{t.last}.
                  </p>
                  <button
                    disabled={disabled}
                    className={s.main}
                    onClick={() =>
                      send(
                        "accept",
                        {},
                        "Turn accepted. Open your passage when ready.",
                      )
                    }
                  >
                    Accept from {chapter}:{t.offered}
                  </button>
                  <button
                    disabled={disabled}
                    onClick={() =>
                      send(
                        "decline",
                        {},
                        "Declined. The original reader keeps this turn.",
                      )
                    }
                  >
                    Decline
                  </button>
                </>
              ) : mine ? (
                t.recipient ? (
                  <>
                    <p>
                      Waiting for {name(t.recipient)} to accept from {chapter}:
                      {t.offered}. This turn is still yours.
                    </p>
                    <button disabled={disabled} onClick={() => send("cancel")}>
                      Cancel offer
                    </button>
                  </>
                ) : (
                  <>
                    <p>
                      Your turn · {t.marker ? "Saved privately at" : "Start at"}{" "}
                      {chapter}:{t.marker ?? t.resume}
                    </p>
                    <button
                      className={s.main}
                      onClick={() => {
                        select(t.first);
                        say("");
                        show("mine");
                      }}
                    >
                      {t.marker
                        ? "Continue from " + chapter + ":" + t.marker
                        : "Read my part"}{" "}
                      <ArrowRight size={17} />
                    </button>
                    {group && group.members.length > 1 && (
                      <button
                        disabled={disabled}
                        onClick={() => offer(t.marker ?? t.resume)}
                      >
                        Offer handoff
                      </button>
                    )}
                    <button
                      disabled={disabled}
                      onClick={() => {
                        if (confirm("Return this turn to the family?"))
                          void send("release", {}, "Turn released.");
                      }}
                    >
                      Release turn
                    </button>
                  </>
                )
              ) : t.reader ? (
                <p>{name(t.reader)} has this turn.</p>
              ) : (
                <>
                  <p>
                    Available · Start at {chapter}:{t.resume}
                  </p>
                  <button
                    className={s.main}
                    disabled={disabled}
                    onClick={() => send("take", {}, "This turn is yours.")}
                  >
                    Take this turn
                  </button>
                </>
              )}
              {owner && !mine && !t.done && t.reader && (
                <button
                  disabled={disabled}
                  onClick={() => {
                    if (
                      confirm(
                        "Reopen " +
                          name(t.reader) +
                          "’s turn (" +
                          title +
                          ", " +
                          rangeText(t.first, t.last) +
                          ")? Any pending offer will be cancelled. The family can pick up from the last agreed starting ayah. Other turns stay unchanged.",
                      )
                    )
                      void send(
                        "reopen",
                        {},
                        "Turn reopened. Your relative will see a notice here.",
                      );
                  }}
                >
                  Reopen turn
                </button>
              )}
              {!active && (
                <button
                  onClick={() => {
                    select(t.first);
                    say("");
                    show("read");
                  }}
                >
                  Follow along
                </button>
              )}
            </div>
          </div>
          <footer className={s.line}>
            <small>
              Separate from your 30-juz khatam. Only the two readers see a
              handoff while it’s pending.
            </small>
            {owner && (
              <button
                disabled={disabled}
                onClick={() => {
                  if (
                    confirm(
                      "Close this session and clear its turns" +
                        (night.weekly ? " and weekly schedule" : "") +
                        "?",
                    )
                  )
                    void send("close", {}, "Session closed.");
                }}
              >
                Close session
              </button>
            )}
          </footer>
        </>
      )}
      <dialog ref={dialog} aria-label={heading} onClose={() => show(null)}>
        <div className={"row " + s.dialogHead}>
          <h2>{heading}</h2>
          <button aria-label="Close" onClick={() => show(null)}>
            <X size={18} />
          </button>
        </div>
        {msg && (
          <p className={s.feedback} role="status">
            {msg}
          </p>
        )}
        {mode === "plan" && (
          <Planner
            busy={disabled}
            create={(data) =>
              send("create", data, "Session ready. Choose your turn.")
            }
          />
        )}
        {mode === "sample" && (
          <>
            <div className={s.notice}>
              <b>Example · 6 turns of 5 ayat</b>
              <span>
                You take 1–5. After ayah 3, offer 4–5 to a relative. The turn
                stays yours until they accept.
              </span>
              <span>
                Another reader can take 6–10. Everyone can follow along.
              </span>
            </div>
            <Reading chapter={67} first={1} last={5} busy={false} />
          </>
        )}
        {(mode === "read" || mode === "mine") && t && (
          <Reading
            key={night?.id + "-" + t.first + "-" + t.version}
            chapter={chapter}
            marker={active ? t.marker : null}
            mark={
              active
                ? (next) =>
                    send(
                      "mark",
                      { next },
                      next ? "Place saved privately." : "Saved place cleared.",
                    )
                : undefined
            }
            first={active ? t.resume : t.first}
            last={t.last}
            busy={disabled}
            finish={
              active
                ? () => send("finish", {}, "Your part is complete.")
                : undefined
            }
            pause={
              active && group && group.members.length > 1 ? offer : undefined
            }
          />
        )}
        {mode === "offer" && t && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(
                "offer",
                { to: new FormData(e.currentTarget).get("to"), next },
                "Offer sent. You keep the turn until they accept.",
              );
            }}
          >
            <label>
              Offer to
              <select name="to" required defaultValue="">
                <option disabled value="">
                  Choose a relative
                </option>
                {group?.members
                  .filter((m) => m.id !== uid)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Next ayah to read
              <select
                value={next}
                onChange={(e) => from(Number(e.target.value))}
              >
                {Array.from({ length: t.last - t.resume + 1 }, (_, i) => (
                  <option key={i} value={t.resume + i}>
                    {chapter}:{t.resume + i}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Share {rangeText(next, t.last)} with this relative. You keep the
              turn until they accept.
            </p>
            <button className={s.main} disabled={disabled}>
              Offer from {chapter}:{next}
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
