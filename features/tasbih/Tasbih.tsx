import { useState } from "react";
import { useSaved } from "../useSaved";
import { Popup } from "@/components/Popup";
import { CircleDot } from "lucide-react";
export function Tasbih() {
  const [previous, remember] = useState(0);
  const [count, set] = useSaved("tasbih", 0);
  return (
    <Popup
      label={
        <>
          <CircleDot />
          Tasbih
        </>
      }
      title="Digital Tasbih"
    >
      <p>Subhanallah · 33 per round · {Math.floor(count / 33)} complete</p>
      <button
        className="counter"
        onClick={() => {
          remember(0);
          set(count + 1);
        }}
      >
        {count}
        <small>Tap to count</small>
      </button>
      <div className="row">
        <button disabled={!count} onClick={() => set(count - 1)}>
          Undo
        </button>
        {previous > 0 && !count ? (
          <button
            onClick={() => {
              set(previous);
              remember(0);
            }}
          >
            Undo reset · {previous}
          </button>
        ) : (
          <button
            disabled={!count}
            onClick={() => {
              remember(count);
              set(0);
            }}
          >
            Reset counter
          </button>
        )}
      </div>
    </Popup>
  );
}
