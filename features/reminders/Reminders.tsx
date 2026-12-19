import { useAccount } from "../account/Session";
import { useAlerts } from "../notifications/Notifications";
import { Bell, Plus } from "lucide-react";
import { useSaved } from "../useSaved";
import { Popup } from "@/components/Popup";
import { calendar } from "@/lib/calendar";
import { Check, Trash2, CalendarPlus } from "lucide-react";
type Goal = {
  id: string;
  title: string;
  time: string;
  category: string;
  done?: string;
};
export function Reminders({ date, time }: { date: string; time: string }) {
  const { profile: alertProfile } = useAccount();
  const alerts = useAlerts();
  const [goals, set] = useSaved<Goal[]>("goals", []);
  return (
    <article className="box reminders">
      <div className="row">
        <h3>Daily reminders</h3>
        <Popup
          label={
            <>
              <Plus size={16} />
              Add
            </>
          }
          title="New daily reminder"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const fields = new FormData(form);
              const title = String(fields.get("title")).trim();
              if (!title) return;
              set(
                [
                  ...goals,
                  {
                    title,
                    time: String(fields.get("time")),
                    category: String(fields.get("category")),
                    id: crypto.randomUUID(),
                  },
                ].sort((a, b) => a.time.localeCompare(b.time)),
              );
              form.reset();
              form.closest("dialog")?.close();
            }}
          >
            <label>
              Reminder title
              <input
                name="title"
                placeholder="Read Al-Mulk before sleep"
                required
                maxLength={100}
                pattern=".*\S.*"
              />
            </label>
            <label>
              Category
              <select name="category">
                {["Al-Quran", "Solat", "Puasa", "Sedekah"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Time (MYT)
              <input type="time" name="time" defaultValue="22:00" required />
            </label>
            {goals.length >= 200 ? (
              <p>Remove a reminder before adding another.</p>
            ) : (
              <small>
                {alerts.active
                  ? "Quiet hours apply to device alerts."
                  : "Saving adds this to your list. Set up device alerts or import the calendar file for a notification."}
              </small>
            )}
            <button disabled={goals.length >= 200}>Save reminder</button>
          </form>
        </Popup>
      </div>
      {!goals.length && (
        <p>Add a daily goal, like reading Al-Mulk before sleep.</p>
      )}
      {goals.map((g) => (
        <div key={g.id} className="goal">
          <button
            aria-pressed={g.done === date}
            onClick={() =>
              set(
                goals.map((x) =>
                  x === g ? { ...g, done: g.done === date ? "" : date } : x,
                ),
              )
            }
          >
            <Check size={16} />
            <span>
              {g.title}
              <small>
                {g.category} · {g.time}{" "}
                {time >= g.time && g.done !== date ? " · Due" : ""}
                {alerts.active && alerts.quiet(g.time)
                  ? " · Muted during quiet hours"
                  : ""}
              </small>
            </span>
          </button>
          <a
            aria-label={"Export daily calendar alert for " + g.title}
            title="Export daily calendar alert"
            download="reminder.ics"
            href={calendar({ ...g, start: date + "T" + g.time }, true)}
          >
            <CalendarPlus size={18} />
          </a>
          <button
            aria-label={"Delete " + g.title}
            onClick={() => set(goals.filter((x) => x !== g))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <div className="alert-status" role="status">
        <button onClick={alerts.open}>
          <Bell size={15} />
          {alerts.failed
            ? "Device alerts · Unable to check"
            : alerts.checking
              ? "Checking alerts…"
              : alerts.active
                ? "Device alerts on"
                : alertProfile
                  ? "Device alerts off · Set up"
                  : "Guest alerts · Use calendar"}
        </button>
        {goals.length > 0 && (
          <small>
            {goals.filter((g) => g.done === date).length}/{goals.length} done ·
            MYT
          </small>
        )}
      </div>
      {goals.length > 0 && !alerts.active && (
        <small>Import the calendar file for a daily alert.</small>
      )}
    </article>
  );
}
