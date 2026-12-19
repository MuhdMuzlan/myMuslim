import { useState } from "react";
import { destination, limits, type Destination } from "./passage";
import type { ReadingPosition } from "../ReaderView";
import s from "./Navigation.module.css";

export function Jump({
  position,
  verseCount,
  juz,
  onGo,
}: {
  position: ReadingPosition;
  verseCount: number;
  juz?: number;
  onGo: (p: ReadingPosition) => void;
}) {
  const [kind, setKind] = useState<Destination>("Ayah");
  const [value, setValue] = useState("");
  const [min, max] = limits(kind, position, verseCount, juz);
  const ready = max >= min;
  const target = ready
    ? destination(kind, value, position, verseCount, juz)
    : null;
  return (
    <form
      className={s.jump}
      onSubmit={(e) => {
        e.preventDefault();
        if (target) onGo(target);
      }}
    >
      <select
        aria-label="Jump by"
        value={kind}
        onChange={(e) => {
          setKind(e.target.value as Destination);
          setValue("");
        }}
      >
        <option>Ayah</option>
        <option>Page</option>
        {!juz && <option>Juz</option>}
      </select>
      <input
        aria-label={kind + " number"}
        inputMode="numeric"
        disabled={!ready}
        placeholder={ready ? min + "–" + max : "Loading…"}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button disabled={!target}>Go</button>
      {ready && value && !target && (
        <small role="status">
          Enter a number from {min} to {max}.
        </small>
      )}
    </form>
  );
}
