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
  const [state, set] = useState<State>();
  const [problem, problemSet] = useState("");
  useEffect(() => {
    let active = true;
    api("account")
      .then((s: State) => {
        if (active) {
          initialise(s);
          set(s);
        }
      })
      .catch(() => {
        if (active) {
          initialise(guest);
          set(guest);
          problemSet(
            "Offline or accounts unavailable. Using separate guest data.",
          );
        }
      });
    const fail = () =>
      problemSet(
        "Could not sync changes. Keep this page open to copy your edits before reloading.",
      );
    const unload = (e: BeforeUnloadEvent) => {
      if (busy()) e.preventDefault();
    };
    window.addEventListener("sync-failed", fail);
    window.addEventListener("beforeunload", unload);
    return () => {
      active = false;
      window.removeEventListener("sync-failed", fail);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
  useEffect(() => {
    if (!state?.configured) return;
    const sync = () => {
      if (!document.hidden) refresh().catch(() => {});
    };
    const timer = setInterval(sync, 20000);
    window.addEventListener("focus", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [state]);
  return (
    <Context.Provider value={state ?? guest}>
      {problem && (
        <div role="alert" className="offline-banner">
          {problem} <button onClick={() => location.reload()}>Reload</button>
        </div>
      )}
      {!state && (
        <p role="status" style={{ textAlign: "center", padding: "3rem" }}>
          Opening myMuslim…
        </p>
      )}
      <div
        key={state ? "ready" : "starting"}
        inert={!state}
        style={{ visibility: state ? "visible" : "hidden" }}
      >
        {children}
      </div>
    </Context.Provider>
  );
}
