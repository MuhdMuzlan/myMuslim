import { authorities, directory } from "./authorities";
import { HandCoins, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Popup } from "@/components/Popup";
export function Zakat({ suggestion }: { suggestion?: string }) {
  const [manual, choose] = useState("");
  const state = manual || suggestion || "";
  const authority = authorities[state];
  const [savings, change] = useState("");
  const [threshold, set] = useState("");
  const eligible = Number(savings) >= Number(threshold);
  return (
    <Popup
      label={
        <>
          <HandCoins />
          Zakat
        </>
      }
      title="Zakat"
      onClose={() => {
        change("");
        set("");
        choose("");
      }}
    >
      <h3>Official zakat authority</h3>
      <label>
        State or Federal Territory
        <select
          value={state}
          onChange={(e) => {
            choose(e.target.value);
            change("");
            set("");
          }}
        >
          <option value="" disabled>
            Choose your state
          </option>
          {Object.keys(authorities).map((k) => (
            <option key={k} value={k}>
              {k === "Wilayah Persekutuan"
                ? "Wilayah Persekutuan · KL, Putrajaya, Labuan"
                : k}
            </option>
          ))}
        </select>
      </label>
      {suggestion && !manual && (
        <small>
          Suggested from your prayer area. Change it here if needed.
        </small>
      )}
      {authority && (
        <div className="authority-card">
          <strong>{authority.name}</strong>
          <small>{new URL(authority.url).hostname}</small>
          <a
            className="official-action"
            target="_blank"
            rel="noopener noreferrer"
            href={authority.url}
          >
            {state === "Perak"
              ? "Open MAIPk payment portal"
              : "Open official portal"}{" "}
            <ExternalLink size={16} />
          </a>
          <small>Opens in a new tab. Your figures stay on this device.</small>
        </div>
      )}
      <a
        className="official-source"
        href={directory}
        target="_blank"
        rel="noopener noreferrer"
      >
        JAWHAR · All zakat agencies ↗
      </a>
      {state && state !== "Selangor" ? (
        <p>
          Check this authority’s current nisab and calculation method. The
          in-app savings estimate covers Selangor only.
        </p>
      ) : (
        <>
          <h3>Selangor savings estimate</h3>
          <p>
            Enter eligible savings across all accounts at the end of one Hijri
            year, excluding interest. Check the applicable nisab with{" "}
            <a
              href="https://www.zakatselangor.com.my/zakat-wang-simpanan/"
              target="_blank"
              rel="noreferrer"
            >
              Lembaga Zakat Selangor
            </a>
            .
          </p>
          <label>
            Savings (RM)
            <input
              autoComplete="off"
              type="number"
              step=".01"
              min="0"
              value={savings}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <label>
            Current nisab (RM)
            <input
              autoComplete="off"
              type="number"
              step=".01"
              min=".01"
              value={threshold}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <output>
            {savings !== "" && Number(savings) >= 0 && Number(threshold) > 0
              ? (eligible ? "Estimate at 2.5% · " : "Below nisab · ") +
                new Intl.NumberFormat("en-MY", {
                  style: "currency",
                  currency: "MYR",
                }).format(eligible ? Number(savings) * 0.025 : 0)
              : "Enter both amounts to calculate."}
          </output>
          <small>Both amounts clear when you close this window.</small>
        </>
      )}
    </Popup>
  );
}
