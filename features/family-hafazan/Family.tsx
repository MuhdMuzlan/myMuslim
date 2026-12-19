"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { useAccount } from "../account/Session";
import { Setup } from "./plans/Setup";
import { Activity } from "./activities/Activity";
import { Dashboard } from "./progress/Dashboard";
import {
  restore,
  initial,
  parseCode,
  type Game,
  type Settings,
} from "./plans/model";
import s from "./Family.module.css";

export function Family() {
  const { profile } = useAccount();
  const storageKey = "myMuslim:family-hafazan:v1:" + (profile?.id ?? "guest");
  return <Workspace key={storageKey} storageKey={storageKey} />;
}
function Workspace({ storageKey }: { storageKey: string }) {
  const [game, set] = useState<Game>();
  const [draft, edit] = useState<Settings>();
  const [paused, pause] = useState(false);
  const [ready, mark] = useState(false);
  const [notice, tell] = useState("");
  const [warning, warn] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  useEffect(() => {
    try {
      last.current = localStorage.getItem(storageKey);
      const saved = restore(last.current);
      set(saved);
      pause(!!saved?.paused);
    } catch {
      warn(true);
    }
    const code = new URLSearchParams(location.search).get("plan");
    if (code) {
      const spec = parseCode(code);
      if (spec) edit(spec);
      tell(
        spec
          ? "Shared plan · Choose readers to start your own copy."
          : "This plan link is invalid. Choose a plan below.",
      );
    }
    mark(true);
    function sync(e: StorageEvent) {
      if (e.key !== storageKey && e.key !== null) return;
      last.current = e.newValue;
      set(restore(e.newValue));
      pause(true);
      edit(undefined);
      tell("Family progress changed in another tab. Check the latest turn.");
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey]);
  function reset() {
    edit(undefined);
    tell("");
    if (location.search) history.replaceState(null, "", "/family-hafazan");
    top.current?.scrollIntoView({ block: "start" });
  }
  function save(next?: Game) {
    reset();
    try {
      const current = localStorage.getItem(storageKey);
      if (current !== last.current) {
        last.current = current;
        set(restore(current));
        pause(true);
        tell("Another tab changed the plan. Check the latest turn.");
        return;
      }
      const raw = next ? JSON.stringify(next) : null;
      if (raw) localStorage.setItem(storageKey, raw);
      else localStorage.removeItem(storageKey);
      last.current = raw;
      warn(false);
    } catch {
      warn(true);
    }
    set(next);
    pause(!!next?.paused);
  }
  return (
    <div className={"page " + s.root} ref={top}>
      {(!game?.round || paused || draft) && (
        <>
          <Link href="/#community">← myCommunity</Link>
          <h1>Family Hafazan</h1>
          <p>One device · Take turns reading, coaching and recalling ayat.</p>
        </>
      )}
      {warning && (
        <p role="alert">
          Storage unavailable. Changes may only last until you leave this page.
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!ready ? (
        <p role="status">Opening family plan…</p>
      ) : draft || !game ? (
        <Setup
          seed={draft ?? initial}
          current={game}
          save={save}
          cancel={game ? reset : undefined}
        />
      ) : game.round && !paused ? (
        <Activity
          game={game}
          save={save}
          pause={() => {
            save({ ...game, paused: true });
          }}
        />
      ) : (
        <Dashboard
          game={game}
          save={save}
          resume={() => {
            save({ ...game, paused: false });
          }}
          replace={() => {
            reset();
            edit(initial);
          }}
          clear={() => save()}
        />
      )}
    </div>
  );
}
