import { useEffect, useState } from "react";
import { validTrack, type Track } from "../tracks";
export type List = { name: string; tracks: Track[] };
const storage = "myMuslim:audio-lists:v1";
export function useLists() {
  const [lists, set] = useState<List[]>([{ name: "My playlist", tracks: [] }]);
  const [warning, warn] = useState("");
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(storage) ?? "null");
      if (
        Array.isArray(data) &&
        data.length &&
        data.every(
          (l) =>
            typeof l?.name === "string" &&
            Array.isArray(l.tracks) &&
            l.tracks.every(validTrack),
        )
      )
        set(data);
    } catch {
      warn("Saved playlists could not be opened.");
    }
  }, []);
  function save(next: List[]) {
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      warn("");
    } catch {
      warn("Storage unavailable. Changes will only last this visit.");
    }
  }
  return { lists, save, warning };
}
