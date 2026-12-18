import { useState, useEffect } from "react";
import { useAccount } from "../account/Session";
import { api } from "../account/storage";
import { Popup } from "@/components/Popup";
import { calendar } from "@/lib/calendar";
export type Item = {
  id: string;
  title: string;
  start: string;
  speaker: string;
  mosque: string;
};
type Listing = Item & { donation?: string; source: string };
type Row = { id: string; author: string; details: Listing; status: string };
export function Feed({
  events,
  save,
  matches,
  onCheck,
}: {
  onCheck: (ids: string[], checked: string) => void;
  matches: (item: Item) => boolean;
  events: Item[];
  save: (v: Item[]) => void;
}) {
  const { profile } = useAccount();
  const [items, set] = useState<Listing[]>([]);
  const [queue, list] = useState<Row[]>([]);
  const [status, notice] = useState("Checking community events…");
  const [message, say] = useState("");
  const committee = profile?.editor || profile?.reviewer;
  async function load() {
    try {
      const data = await api("events");
      const upcoming = data.events
        .filter((e: Listing) => Date.parse(e.start + "+08:00") >= Date.now())
        .sort((a: Listing, b: Listing) => a.start.localeCompare(b.start));
      set(upcoming);
      onCheck(data.cancelled ?? [], data.checked);
      notice(
        (data.unavailable
          ? "Feed unavailable · "
          : upcoming.length
            ? ""
            : "No upcoming listings · ") +
          "Checked " +
          new Date(data.checked).toLocaleTimeString(),
      );
      if (committee) list(await api("events", { action: "list" }));
    } catch {
      notice("Community feed unavailable.");
    }
  }
  useEffect(() => {
    load();
    const t = setInterval(load, 120000);
    return () => clearInterval(t);
  }, [committee]);
  async function update(action: string, id?: string, details?: object) {
    try {
      await api("events", { action, id, details });
      say(
        action === "propose"
          ? "Submitted for independent review."
          : "Listing updated.",
      );
      await load();
      return true;
    } catch (e) {
      say((e as Error).message);
      return false;
    }
  }
  const visible = items.filter(matches);
  return (
    <div>
      <small>{status}</small>
      {items.length > 0 && !visible.length && (
        <p>No matching upcoming listings.</p>
      )}
      {visible.map((e, index) => (
        <div key={e.id} className="entry">
          <div>
            <small>
              {index === 0 ? "Up next · " : ""}
              {e.source} · {e.mosque}
            </small>
            <strong>{e.title}</strong>
            <small>
              {e.start.replace("T", " ")} MYT · {e.speaker}
            </small>
            <a download="masjid.ics" href={calendar(e)}>
              Calendar
            </a>
            {e.donation && (
              <p>
                <a target="_blank" rel="noreferrer" href={e.donation}>
                  Infak · {new URL(e.donation).hostname} ↗
                </a>{" "}
                · Check the recipient before paying.
              </p>
            )}
          </div>
          <button
            disabled={events.length >= 250 || events.some((v) => v.id === e.id)}
            onClick={() =>
              save([
                ...events,
                {
                  id: e.id,
                  title: e.title,
                  mosque: e.mosque,
                  start: e.start,
                  speaker: e.speaker,
                },
              ])
            }
          >
            {events.some((v) => v.id === e.id)
              ? "Saved"
              : events.length >= 250
                ? "List full"
                : "Save copy"}
          </button>
        </div>
      ))}
      {committee && (
        <Popup title="Committee listings" label="Manage listings">
          {profile.editor && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const data = new FormData(f);
                if (!data.get("donation")) data.delete("donation");
                if (
                  await update("propose", undefined, Object.fromEntries(data))
                )
                  f.reset();
              }}
            >
              <label>
                Masjid
                <input name="mosque" required maxLength={100} />
              </label>
              <label>
                Programme
                <input name="title" required maxLength={100} />
              </label>
              <label>
                Speaker
                <input name="speaker" maxLength={100} />
              </label>
              <label>
                Start (MYT)
                <input name="start" type="datetime-local" required />
              </label>
              <label>
                Committee Infak page (optional)
                <input type="url" name="donation" placeholder="https://" />
              </label>
              <button>Submit for review</button>
            </form>
          )}
          <p role="status">{message}</p>
          {queue.map((row) => (
            <article key={row.id}>
              <b>
                {row.status} · {row.details.title}
              </b>
              <p>
                {row.details.mosque} · {row.details.speaker} ·{" "}
                {row.details.start} MYT
              </p>
              <small>{row.details.donation}</small>
              {profile.reviewer &&
                row.author !== profile.id &&
                row.status === "pending" && (
                  <button
                    onClick={() =>
                      confirm(
                        "Have you checked the event and any donation destination directly with the committee?",
                      ) && update("approved", row.id)
                    }
                  >
                    Approve listing
                  </button>
                )}
              <button
                onClick={() =>
                  confirm("Withdraw this listing?") &&
                  update("cancelled", row.id)
                }
              >
                Withdraw
              </button>
            </article>
          ))}
        </Popup>
      )}
    </div>
  );
}
