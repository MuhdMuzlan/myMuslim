import { useState } from "react";
import { useSaved } from "../useSaved";
import { Popup } from "@/components/Popup";
import { CalendarPlus, Trash2 } from "lucide-react";
type EventItem = {
  id: string;
  mosque: string;
  title: string;
  start: string;
  speaker: string;
};
import { Feed } from "./Feed";
import { calendar } from "@/lib/calendar";
export function Events() {
  const [events, set] = useSaved<EventItem[]>("events", []);
  const [feed, sync] = useState<{ ids: string[]; checked: string }>({
    ids: [],
    checked: "",
  });
  const [query, search] = useState("");
  const matches = (e: EventItem) =>
    [e.mosque, e.title, e.speaker].some((v) =>
      v.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const saved = events
    .filter(matches)
    .sort((a, b) => a.start.localeCompare(b.start));
  return (
    <article className="box">
      <div className="row">
        <h3>Masjid events</h3>
        <Popup title="Save a personal event" label="+ Personal event">
          <p className="privacy-note">
            Only you can see this in myMuslim. It won’t appear in public
            listings.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const data = new FormData(f);
              const get = (name: string) => String(data.get(name)).trim();
              set(
                [
                  ...events,
                  {
                    id: crypto.randomUUID(),
                    mosque: get("Masjid"),
                    title: get("Event"),
                    speaker: get("Speaker"),
                    start: get("start"),
                  },
                ].sort((a, b) => a.start.localeCompare(b.start)),
              );
              search("");
              f.reset();
              f.closest("dialog")?.close();
            }}
          >
            {["Masjid", "Event", "Speaker"].map((field) => (
              <label key={field}>
                {field}
                <input
                  pattern={field === "Speaker" ? undefined : ".*\\S.*"}
                  name={field}
                  maxLength={100}
                  required={field !== "Speaker"}
                />
              </label>
            ))}
            <label>
              Date and time (MYT)
              <input name="start" type="datetime-local" required />
            </label>
            {events.length >= 250 && (
              <p>Remove a saved event before adding another.</p>
            )}
            <button disabled={events.length >= 250}>Save personal event</button>
          </form>
        </Popup>
      </div>
      <label>
        Find a masjid, programme or speaker
        <input
          type="search"
          value={query}
          placeholder="Search listings and saved events"
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {query && <button onClick={()=>search("")}>Clear search</button>}
      <Feed
        onCheck={(ids, checked) => sync({ ids, checked })}
        events={events}
        save={set}
        matches={matches}
      />
      <h3>My saved events</h3>
      <small>
        Private · Only you
        {feed.checked && events.length > 0
          ? " · Listings checked " +
            new Date(feed.checked).toLocaleTimeString("en-MY", {
              hour: "numeric",
              minute: "2-digit",
              timeZone: "Asia/Kuala_Lumpur",
            }) +
            " MYT"
          : ""}
      </small>
      {events.length > 0 && saved.length === 0 && (
        <p>No matching saved events.</p>
      )}
      {!events.length && (
        <p>
          Add your own programme or save a copy. Saved copies and calendar
          imports are independent of later changes.
        </p>
      )}
      {saved.map((ev) => (
        <div key={ev.id} className="entry">
          <div>
            <small>
              {ev.mosque} · {ev.start.replace("T", " ")} MYT
            </small>
            <strong>{ev.title}</strong>
            {feed.ids.includes(ev.id) && (
              <p role="alert">
                Cancelled by organiser · Remove any imported calendar alert
                separately.
              </p>
            )}
            <small>{ev.speaker}</small>
            {!feed.ids.includes(ev.id) && (
              <a download="masjid.ics" href={calendar(ev)}>
                <CalendarPlus size={15} /> Remind me · Calendar
              </a>
            )}
          </div>
          <button
            aria-label={"Delete " + ev.title}
            onClick={() => set(events.filter((x) => x.id !== ev.id))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
    </article>
  );
}
