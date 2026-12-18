import { useState } from "react";
import { api, busy, refresh, read } from "../account/storage";
import { guestReminders, missing, type Reminder } from "./merge";
import { useSaved } from "../useSaved";
export function Review({ finish }: { finish: (message: string) => void }) {
  const [account] = useSaved<Reminder[]>("goals", []);
  const [guest] = useState(guestReminders);
  const [selected, pick] = useState<string[]>([]);
  const [waiting, wait] = useState(false);
  const [error, fail] = useState("");
  const choices = missing(account, guest);
  const chosen = choices.filter((g) => selected.includes(g.id));
  async function save() {
    wait(true);
    fail("");
    try {
      if (busy())
        throw Error("Wait for account changes to sync, then try again.");
      const { records } = await api("account");
      const row = records.find(
        (r: { key: string }) => r.key === "myMuslim:goals",
      );
      const existing: Reminder[] = row?.value ?? [];
      const add = missing(existing, chosen);
      if (existing.length + add.length > 200)
        throw Error(
          "Your account can hold up to 200 reminders. Select fewer reminders.",
        );
      if (
        busy() ||
        (read("myMuslim:goals") !== JSON.stringify(account) &&
          read("myMuslim:goals") !== null)
      )
        throw Error("Your reminders changed. Review the list again.");
      if (add.length)
        await api("account", {
          key: "myMuslim:goals",
          value: [...existing, ...add].sort((a, b) =>
            a.time.localeCompare(b.time),
          ),
          revision: row?.revision ?? 0,
        });
      await refresh();
      finish(
        "Added " +
          add.length +
          (add.length === 1 ? " reminder" : " reminders") +
          " · " +
          (existing.length + add.length) +
          " in your account.",
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>
        Choose reminders to copy from this browser. Your guest list and existing
        account reminders stay intact.
      </p>
      <h3>On this device · {choices.length} new</h3>
      {choices.map((g) => (
        <label className="checkline choice" key={g.id}>
          <input
            type="checkbox"
            disabled={waiting}
            checked={selected.includes(g.id)}
            onChange={(e) =>
              pick(
                e.target.checked
                  ? [...selected, g.id]
                  : selected.filter((id) => id !== g.id),
              )
            }
          />
          <span>
            {g.title}
            <small>
              {g.time} MYT · {g.category}
            </small>
          </span>
        </label>
      ))}
      {!choices.length && (
        <p>
          {guest.length
            ? "All guest reminders are already in your account."
            : "No guest reminders on this browser."}
        </p>
      )}
      {account.length > 0 && (
        <details>
          <summary>In your account · {account.length}</summary>
          {account.map((g) => (
            <p key={g.id}>
              {g.title} · {g.time} MYT
            </p>
          ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      {!!choices.length && (
        <button
          className="primary-alert"
          disabled={!chosen.length || waiting}
          onClick={save}
        >
          {waiting ? "Adding…" : "Add selected (" + chosen.length + ")"}
        </button>
      )}
      <button disabled={waiting} onClick={() => finish("No reminders added.")}>
        {choices.length ? "Skip" : "Continue"} to notification settings
      </button>
    </>
  );
}
