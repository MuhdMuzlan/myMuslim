import { useState } from "react";
import { shareCode, type Settings } from "./model";
import s from "../Family.module.css";
export function Share({ spec }: { spec: Settings }) {
  const [message, set] = useState("");
  const url =
    location.origin +
    "/family-hafazan?plan=" +
    encodeURIComponent(shareCode(spec));
  return (
    <details>
      <summary>Share this reading plan</summary>
      <p>
        Send a fresh copy of the passages and activity order. Names, results and
        review lists stay here. Each device tracks its own turns.
      </p>
      <input
        aria-label="Plan link"
        readOnly
        value={url}
        onFocus={(e) => e.target.select()}
      />
      <div className={s.row}>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              set("Plan link copied.");
            } catch {
              set("Select the link above and copy it manually.");
            }
          }}
        >
          Copy plan link
        </button>
        {typeof navigator.share === "function" && (
          <button
            onClick={async () => {
              try {
                await navigator.share({ title: "Family Hafazan", url });
              } catch (e) {
                if ((e as Error).name !== "AbortError")
                  set("Copy the link to share it.");
              }
            }}
          >
            Share
          </button>
        )}
      </div>
      <small role="status">{message}</small>
    </details>
  );
}
