"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { api, busy, initialise, refresh, type State } from "./storage";

const guest: State = {
  profile: null,
  configured: false,
  emailEnabled: false,
  publicKey: null,
  records: [],
};
const Context = createContext(guest);
export const useAccount = () => useContext(Context);

export function Session({ children }: { children: React.ReactNode }) {
  const [state, set] = useState<State>(guest);
  const [problem, problemSet] = useState("");

  useEffect(() => {
    let active = true;
    api("account")
      .then((s: State) => {
        if (!active) return;
        initialise(s);
        set(s);
        if (s.profile) {
          for (const row of s.records) {
            window.dispatchEvent(
              new CustomEvent("profile-change", {
                detail: { key: row.key, newValue: JSON.stringify(row.value) },
              }),
            );
          }
        }
      })
      .catch(() => {
        if (!active) return;
        initialise(guest);
        set(guest);
      });

    const fail = () =>
      problemSet(
        "Could not sync latest change. Stay online and tap Retry sync.",
      );
    const recovered = () => problemSet("");
    const unload = (e: BeforeUnloadEvent) => {
      if (busy()) e.preventDefault();
    };
    window.addEventListener("sync-failed", fail);
    window.addEventListener("sync-recovered", recovered);
    window.addEventListener("beforeunload", unload);
    return () => {
      active = false;
      window.removeEventListener("sync-failed", fail);
      window.removeEventListener("sync-recovered", recovered);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);

  useEffect(() => {
    if (!state.configured) return;
    const sync = () => {
      if (!document.hidden) refresh().catch(() => {});
    };
    const timer = setInterval(sync, 20000);
    window.addEventListener("focus", sync);
    window.addEventListener("online", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", sync);
      window.removeEventListener("online", sync);
    };
  }, [state]);

  return (
    <Context.Provider value={state}>
      {problem && (
        <div role="alert" className="offline-banner">
          {problem}{" "}
          <button onClick={() => refresh().catch(() => {})}>Retry sync</button>
        </div>
      )}
      {children}
    </Context.Provider>
  );
}
