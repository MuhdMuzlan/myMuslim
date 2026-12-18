import { useSaved } from "../useSaved";

import { Popup } from "@/components/Popup";
export function Tadarus() {
  const [juz, set] = useSaved<number[]>("juz", []);
  return (
    <article className="box private-juz">
      <div className="row">
        <h3>My Juz progress</h3>
        <b>{juz.length}/30 juz</b>
      </div>
      <progress max={30} value={juz.length} />
      <div className="row">
        <small>
          {juz.length === 30 ? "Khatam complete" : "Private · Only you"}
        </small>
        <Popup label="Update juz" title="My personal Khatam">
          <p>
            Only you see this log. Select each completed juz. Tap again to undo.
          </p>
          <div className="juz">
            {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
              <button
                aria-pressed={juz.includes(n)}
                key={n}
                onClick={() =>
                  set(
                    juz.includes(n) ? juz.filter((x) => x !== n) : [...juz, n],
                  )
                }
              >
                {n}
              </button>
            ))}
          </div>
          <p>{juz.length} of 30 complete</p>
        </Popup>
      </div>
    </article>
  );
}

