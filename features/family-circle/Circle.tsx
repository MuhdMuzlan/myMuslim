"use client";
import { useState, useEffect, useRef } from "react";
import {
  Users,
  LockKeyhole,
  UserRound,
  UserPlus,
  BookOpen,
  ArrowRight,
  Check,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { SurahNight } from "../surah-night/Night";
import { useAccount } from "../account/Session";
import { useRouter } from "next/navigation";
import {
  checkpoint,
  pinKey,
  reference,
  type Reservation,
  parseRef,
} from "./position";
import { api, read } from "../account/storage";
import { Popup } from "@/components/Popup";
import { chapterCatalog } from "@/lib/quran-data.json";
import { nextAvailable, following } from "./assignment";
import ranges from "./ranges.json";
import s from "./Circle.module.css";

type Group = {
  id: string;
  name: string;
  owner: string;
  cycle: number;
  members: { id: string; name: string }[];
  invites: { id: string; label: string; expires: string }[];
  reserved: Reservation[];
  completed: { juz: number; undo: boolean }[];
};
export function Circle({ today }: { today: HTMLDivElement | null }) {
  const invite = useRef<HTMLDialogElement>(null);
  const { profile } = useAccount();
  const router = useRouter();
  const [group, set] = useState<Group | null>();
  const [saving, busy] = useState(false);
  const [message, say] = useState("");
  const [offline, failed] = useState(false);
  const [codes, store] = useState<Record<string, string>>({});
  const [chosen, choose] = useState(0);
  const [lost, conflict] = useState(0);
  const request = useRef(0);
  const panel = useRef<HTMLDivElement>(null);
  function selectJuz(n: number) {
    choose(n);
    conflict(0);
    say("");
    requestAnimationFrame(() => {
      if (matchMedia("(max-width:840px)").matches)
        panel.current?.scrollIntoView({ block: "nearest" });
    });
  }
  async function load() {
    const serial = ++request.current;
    try {
      const data = await api("circle", { action: "read" });
      if (serial === request.current) {
        set(data);
        failed(false);
      }
    } catch {
      if (serial === request.current) failed(true);
    }
  }
  useEffect(() => {
    if (!profile) return;
    const n = Number(new URLSearchParams(location.search).get("familyJuz"));
    if (ranges[n - 1]) choose(n);
    const update = () => {
      if (!document.hidden) void load();
    };
    update();
    const timer = setInterval(update, 12000);
    document.addEventListener("visibilitychange", update);
    return () => {
      request.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [profile]);
  async function send(action: string, extra: object = {}, success = "") {
    if ("juz" in extra && typeof extra.juz === "number") choose(extra.juz);
    busy(true);
    conflict(0);
    say("");
    try {
      const result = await api("circle", {
        action,
        circle: group?.id,
        cycle: group?.cycle,
        ...extra,
      });
      if (action === "invite")
        store((old) => ({ ...old, [result.id]: result.token }));
      if (["disband", "reset", "join", "leave", "create"].includes(action))
        choose(0);
      say(success);
      return true;
    } catch (e) {
      if (
        action === "reserve" &&
        "juz" in extra &&
        typeof extra.juz === "number"
      )
        conflict(extra.juz);
      say((e as Error).message);
      return false;
    } finally {
      await load();
      busy(false);
    }
  }
  const owner = group?.owner === profile?.id;
  const names = (id: string) =>
    group?.members.find((m) => m.id === id)?.name ?? "Member";
  const mine = group?.reserved.filter((x) => x.reader === profile?.id) ?? [];
  const offers =
    group?.reserved.filter((x) => x.recipient === profile?.id) ?? [];
  const juz =
    chosen ||
    offers[0]?.juz ||
    mine[0]?.juz ||
    ranges.findIndex(
      (_, i) =>
        !group?.completed.some((c) => c.juz === i + 1) &&
        !group?.reserved.some((r) => r.juz === i + 1),
    ) + 1 ||
    1;
  const held = group?.reserved.find((x) => x.juz === juz);
  const done = group?.completed.find((x) => x.juz === juz);
  const alternative =
    group && (done || (held && held.reader !== profile?.id))
      ? nextAvailable(group, juz)
      : null;
  const range = ranges[juz - 1];
  let pin = null;
  try {
    if (group) pin = checkpoint(juz, group, read(pinKey(juz)));
  } catch {}
  const start =
    held?.reader === profile?.id ? parseRef(juz, held?.starting) : null;
  const open = "/read?juz=" + juz;
  const incoming = start && pin?.assignment !== held?.assignment;
  const suggestion =
    pin && !incoming
      ? following(pin, chapterCatalog[pin.chapter - 1].verseCount, range.last)
      : null;
  const resume = incoming ? start : (pin ?? start);
  const ref = (p: typeof range.first) =>
    chapterCatalog[p.chapter - 1].name + " " + p.chapter + ":" + p.verse;
  const status = (
    <div role="status">
      {message}
      {offline && (
        <p>
          Could not refresh this circle. <button onClick={load}>Retry</button>
        </p>
      )}
    </div>
  );
  const privacy =
    "Members see names, reservations and group progress. Your prayers and private reading log stay private.";
  return (
    <>
      <SurahNight
        key={group?.id ?? "intro"}
        group={group}
        today={today}
        invite={() => invite.current?.showModal()}
        juzOffers={offers.length}
      />
      {today &&
        group &&
        (offers.length > 0 || mine.length > 0) &&
        createPortal(
          <button
            onClick={() => {
              const item = offers[0] ?? mine[0];
              selectJuz(item.juz);
              requestAnimationFrame(() => {
                panel.current?.focus({ preventScroll: true });
                panel.current?.scrollIntoView({ block: "center" });
              });
            }}
          >
            <Users size={18} />
            <span>
              {offers.length ? "Review handoff" : "Family Tadarus"}
              <b>Juz {(offers[0] ?? mine[0]).juz}</b>
            </span>
            <ArrowRight size={16} />
          </button>,
          today,
        )}
      <article id="family-board" className={"box " + s.family}>
        <div className={s.bar}>
          <h3>
            <Users size={20} /> Tadarus Groups
          </h3>
          {profile && group && (
            <div className={s.actions}>
              <button
                aria-label="Refresh family circle"
                disabled={saving}
                onClick={load}
              >
                <RefreshCw size={16} />
              </button>
              <Popup
                label={
                  <>
                    <Users size={16} />
                    {group.members.length}{" "}
                    {group.members.length === 1 ? "member" : "members"}
                  </>
                }
                title="Circle members"
              >
                <p>{privacy}</p>
                {group.members.map((m) => (
                  <div className={s.bar} key={m.id}>
                    <span>
                      {m.name}
                      {m.id === profile.id ? " (you)" : ""}
                      {m.id === group.owner ? " · Owner" : ""}
                    </span>
                    {owner && m.id !== profile.id && (
                      <button
                        disabled={saving}
                        onClick={() =>
                          confirm(
                            "Remove " +
                              m.name +
                              " and release their reservations?",
                          ) && send("remove", { target: m.id })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                <hr />
                {owner ? (
                  <>
                    <button
                      disabled={saving}
                      onClick={() =>
                        confirm(
                          "Start a new cycle? This clears the board and releases all reservations.",
                        ) && send("reset", {}, "New cycle started.")
                      }
                    >
                      Start new cycle
                    </button>
                    <button
                      disabled={saving}
                      onClick={() =>
                        confirm(
                          "Delete this circle and all cycles permanently?",
                        ) && send("disband")
                      }
                    >
                      Disband circle
                    </button>
                  </>
                ) : (
                  <button
                    disabled={saving}
                    onClick={() =>
                      confirm("Leave and release your reservations?") &&
                      send("leave")
                    }
                  >
                    Leave circle
                  </button>
                )}
                {status}
              </Popup>
              {owner && (
                <Popup
                  dialogRef={invite}
                  title="Invite family"
                  label={
                    <>
                      <UserPlus size={16} />
                      Invite
                    </>
                  }
                >
                  <p>
                    Each code works once for 24 hours. Copy it before leaving
                    this page. Only you see invitation labels.
                  </p>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      if (
                        await send("invite", {
                          name: new FormData(form).get("name"),
                        })
                      )
                        form.reset();
                    }}
                  >
                    <label>
                      Invitation label
                      <input
                        required
                        maxLength={70}
                        name="name"
                        placeholder="e.g. Auntie Sara"
                      />
                    </label>
                    <button disabled={saving}>Create invite code</button>
                  </form>
                  {status}
                  {group.invites.map((i) => (
                    <div className={s.invite} key={i.id}>
                      <strong>{i.label}</strong>
                      <small>
                        Expires{" "}
                        {new Date(i.expires).toLocaleString("en-MY", {
                          timeZone: "Asia/Kuala_Lumpur",
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })}{" "}
                        MYT
                      </small>
                      {codes[i.id] && (
                        <input
                          readOnly
                          aria-label={"Code for " + i.label}
                          value={codes[i.id]}
                          onFocus={(e) => e.target.select()}
                        />
                      )}
                      <div className={s.actions}>
                        {codes[i.id] && (
                          <button
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(
                                  codes[i.id],
                                );
                                say("Copied code for " + i.label);
                              } catch {
                                say("Select the code and copy it manually.");
                              }
                            }}
                          >
                            Copy code
                          </button>
                        )}
                        <button
                          disabled={saving}
                          onClick={() =>
                            send(
                              "revoke",
                              { invite: i.id },
                              "Invitation revoked.",
                            )
                          }
                        >
                          Revoke
                        </button>
                      </div>
                    </div>
                  ))}
                </Popup>
              )}
            </div>
          )}
        </div>
        {!profile || group === null ? (
          <div className={s.welcome}>
            <div>
              <h4>Create or join a Tadarus group</h4>
              <p>
                Start a shared 30-juz khatam circle, invite family or friends
                with private single-use codes, and coordinate reading together.
              </p>
              <small>{privacy}</small>
            </div>
            {!profile ? (
              <button
                onClick={() =>
                  document
                    .querySelector<HTMLButtonElement>(".account > button")
                    ?.click()
                }
              >
                Sign in to create a Tadarus group <ArrowRight size={16} />
              </button>
            ) : (
              <div className={s.actions}>
                {(["create", "join"] as const).map((action) => (
                  <Popup
                    key={action}
                    title={
                      action === "create"
                        ? "Create a Tadarus group"
                        : "Join a Tadarus group"
                    }
                    label={
                      action === "create"
                        ? "Create Tadarus group"
                        : "Join with code"
                    }
                  >
                    <p>{privacy}</p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        send(
                          action,
                          Object.fromEntries(new FormData(e.currentTarget)),
                        );
                      }}
                    >
                      <label>
                        {action === "create"
                          ? "Group name"
                          : "Invitation code"}
                        <input
                          required
                          name={action === "create" ? "name" : "token"}
                          maxLength={action === "create" ? 70 : 100}
                        />
                      </label>
                      <button disabled={saving}>
                        {action === "create" ? "Create group" : "Join group"}
                      </button>
                    </form>
                    {status}
                  </Popup>
                ))}
              </div>
            )}
          </div>
        ) : group ? (
          <>
            <div className={s.summary}>
              <div className={s.bar}>
                <div>
                  <small>
                    {group.name} · Cycle {group.cycle}
                  </small>
                  <h4>{group.completed.length} / 30 juz complete</h4>
                </div>
                <strong>
                  {group.completed.length === 30
                    ? "Khatam complete"
                    : 30 -
                      group.completed.length -
                      group.reserved.length +
                      " available · " +
                      group.reserved.length +
                      " reserved"}
                </strong>
              </div>
              <progress
                aria-label="Family completion"
                max={30}
                value={group.completed.length}
              />
            </div>
            <div className={s.actions}>
              {offers.map((o) => (
                <button key={o.juz} onClick={() => selectJuz(o.juz)}>
                  Handoff from {names(o.reader)} · Juz {o.juz}
                </button>
              ))}
              {mine.map((r) => (
                <button key={r.juz} onClick={() => selectJuz(r.juz)}>
                  My juz {r.juz}
                </button>
              ))}
            </div>
            <div className={s.layout}>
              <div>
                <div className={s.grid}>
                  {ranges.map((_, i) => {
                    const n = i + 1,
                      r = group.reserved.find((x) => x.juz === n);
                    const state = group.completed.some((x) => x.juz === n)
                      ? "Complete"
                      : r?.reader === profile.id
                        ? "Mine"
                        : r
                          ? "Reserved"
                          : "Available";
                    return (
                      <button
                        key={n}
                        disabled={saving}
                        data-state={state}
                        aria-label={"Juz " + n + " · " + state}
                        aria-pressed={juz === n}
                        onClick={() => selectJuz(n)}
                      >
                        {n}
                        {state === "Mine" && (
                          <UserRound aria-hidden="true" size={12} />
                        )}
                        {state === "Reserved" && (
                          <LockKeyhole aria-hidden="true" size={12} />
                        )}
                        {state === "Complete" && <Check size={12} />}
                      </button>
                    );
                  })}
                </div>
                <div className={s.legend}>
                  <span>Available</span>
                  <span>
                    <LockKeyhole size={12} /> Reserved
                  </span>
                  <span>
                    <UserRound size={12} /> Mine
                  </span>
                  <span>✓ Complete</span>
                </div>
              </div>
              <div
                ref={panel}
                tabIndex={-1}
                className={s.panel}
                key={juz}
                aria-live="polite"
              >
                <h4>Juz {juz}</h4>
                <small>
                  {ref(range.first)} – {ref(range.last)}
                </small>
                <p>
                  {done
                    ? "Completed"
                    : held
                      ? held.reader === profile.id
                        ? "Reserved by you"
                        : "Reserved by " + names(held.reader)
                      : "Available to reserve"}
                </p>
                {!offline &&
                  !saving &&
                  (lost === juz ||
                    (held &&
                      held.reader !== profile.id &&
                      held.recipient !== profile.id)) &&
                  (done || (held?.reader !== profile.id && held)) && (
                    <div className={s.alternative}>
                      {lost === juz
                        ? "This juz was taken before your reservation went through."
                        : "Previewing won’t change this reservation."}
                      {alternative ? (
                        <button onClick={() => selectJuz(alternative)}>
                          View available Juz {alternative} →
                        </button>
                      ) : (
                        <small>No other juz is available right now.</small>
                      )}
                    </div>
                  )}
                <div className={s.actions}>
                  {!done && !held && (
                    <>
                      <button
                        disabled={saving}
                        onClick={async () => {
                          if (await send("reserve", { juz })) router.push(open);
                        }}
                      >
                        Reserve and read
                      </button>
                      <button
                        disabled={saving}
                        onClick={() =>
                          send("reserve", { juz }, "Reserved juz " + juz)
                        }
                      >
                        Reserve for later
                      </button>
                    </>
                  )}
                  <Link
                    className={held?.reader === profile.id ? s.read : s.preview}
                    href={open}
                    prefetch={false}
                  >
                    <BookOpen size={16} />
                    {held?.reader === profile.id
                      ? resume
                        ? (incoming ? "Continue handoff · " : "Resume ") +
                          reference(resume)
                        : "Read juz " + juz
                      : "Preview juz " + juz}
                  </Link>
                  {resume && (
                    <Link
                      className={s.preview}
                      href={open + "&at=" + reference(range.first)}
                    >
                      Start from beginning
                    </Link>
                  )}
                  {pin && start && reference(pin) !== reference(start) && (
                    <Link
                      className={s.preview}
                      href={open + "&at=" + reference(incoming ? pin : start)}
                    >
                      {incoming ? "Earlier pin" : "Handoff"} ·{" "}
                      {reference(incoming ? pin : start)}
                    </Link>
                  )}
                  {done?.undo && (
                    <button
                      disabled={saving}
                      onClick={() =>
                        send("mark", { juz, done: false }, "Completion undone.")
                      }
                    >
                      Undo completion
                    </button>
                  )}
                  {held?.reader === profile.id && (
                    <>
                      <button
                        disabled={saving}
                        onClick={() => {
                          choose(juz);
                          send(
                            "mark",
                            { juz, done: true },
                            "Juz " + juz + " completed for the circle.",
                          );
                        }}
                      >
                        Mark complete
                      </button>
                      <button
                        disabled={saving}
                        onClick={() =>
                          send("release", { juz }, "Reservation released.")
                        }
                      >
                        Release
                      </button>
                      {held.recipient ? (
                        <button
                          disabled={saving}
                          onClick={() =>
                            send("cancel", { juz, target: held.recipient })
                          }
                        >
                          Cancel offer to {names(held.recipient)}
                        </button>
                      ) : (
                        group.members.length > 1 && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const nextAyah = String(
                                new FormData(e.currentTarget).get("nextAyah") ||
                                  "",
                              ).trim();
                              if (nextAyah && !parseRef(juz, nextAyah)) {
                                say(
                                  "Enter an ayah between " +
                                    reference(range.first) +
                                    " and " +
                                    reference(range.last) +
                                    ".",
                                );
                                return;
                              }
                              if (
                                nextAyah &&
                                !confirm(
                                  "Share " +
                                    nextAyah +
                                    " as the next ayah with this relative? Your private pin stays private.",
                                )
                              )
                                return;
                              send(
                                "offer",
                                {
                                  juz,
                                  nextAyah,
                                  target: new FormData(e.currentTarget).get(
                                    "target",
                                  ),
                                },
                                "Reserved by you until accepted.",
                              );
                            }}
                          >
                            <label>
                              Hand off to
                              <select name="target" required defaultValue="">
                                <option value="">Select a relative</option>
                                {group.members
                                  .filter((m) => m.id !== profile.id)
                                  .map((m) => (
                                    <option value={m.id} key={m.id}>
                                      {m.name}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <label>
                              Next ayah to read (optional)
                              <input
                                name="nextAyah"
                                maxLength={7}
                                placeholder={"e.g. " + reference(range.first)}
                              />
                            </label>
                            {pin && suggestion && (
                              <button
                                type="button"
                                className={s.suggest}
                                onClick={(e) => {
                                  const field =
                                    e.currentTarget.form?.elements.namedItem(
                                      "nextAyah",
                                    ) as HTMLInputElement;
                                  field.value = reference(suggestion);
                                  field.focus();
                                }}
                              >
                                Finished {reference(pin)}? Use{" "}
                                {reference(suggestion)}
                              </button>
                            )}
                            <small>
                              Only the recipient sees the ayah you enter.
                            </small>
                            <button disabled={saving}>Offer handoff</button>
                          </form>
                        )
                      )}
                    </>
                  )}
                  {held?.recipient === profile.id && (
                    <>
                      {held.offered && <strong>Start at {held.offered}</strong>}
                      <button
                        disabled={saving}
                        onClick={() =>
                          send(
                            "accept",
                            { juz, target: held.reader },
                            "Handoff accepted.",
                          )
                        }
                      >
                        Accept handoff
                      </button>
                      <button
                        disabled={saving}
                        onClick={() =>
                          send("decline", { juz, target: held.reader })
                        }
                      >
                        Decline
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
            <small>{privacy}</small>
          </>
        ) : (
          !offline && <p>Loading your circle…</p>
        )}
        {status}
      </article>
    </>
  );
}
