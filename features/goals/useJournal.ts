"use client";
import { useEffect, useState } from "react";
import { useSaved } from "../useSaved";
import { dateKey, today, empty, defaults, type Journal } from "./model";
export function useJournal() {
  const [data, save] = useSaved("quranJournal", empty);
  const [goals, setGoals] = useSaved("quranGoals", defaults);
  const [day, setDay] = useState(() => dateKey());
  useEffect(() => {
    const sync = () => setDay(dateKey());
    const timer = setInterval(sync, 15000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  function update(change: (j: Journal) => Journal) {
    const now = dateKey();
    setDay(now);
    save(change(today(data, now)));
  }
  return { journal: today(data, day), update, goals, setGoals };
}
