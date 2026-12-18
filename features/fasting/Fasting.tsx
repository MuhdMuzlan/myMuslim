import { useSaved } from "../useSaved";
export function Fasting({ ramadan, date }: { ramadan: boolean; date: string }) {
  const [total, setTotal] = useSaved("owed", 0);
  const [paid, setPaid] = useSaved("paid", 0);
  const [days, setDays] = useSaved<string[]>("fasts", []);
  const logged = days.includes(date);
  return (
    <article className="box">
      <div className="row">
        <h3>{ramadan ? "Ramadan fast" : "Puasa Qada"}</h3>
        {ramadan ? (
          <button
            onClick={() =>
              setDays(logged ? days.filter((x) => x !== date) : [...days, date])
            }
          >
            {logged ? "Undo today" : "Log fast"}
          </button>
        ) : (
          <button disabled={paid >= total} onClick={() => setPaid(paid + 1)}>
            +1 Qada
          </button>
        )}
      </div>
      {ramadan ? (
        <p>
          {logged ? "Logged for today" : "Not logged today"} · All time ·{" "}
          {days.length} {days.length === 1 ? "fast" : "fasts"} recorded
        </p>
      ) : (
        <>
          <label>
            Total owed{" "}
            <input
              style={{ width: 75, display: "inline" }}
              type="number"
              min={paid}
              onFocus={(e) => e.currentTarget.select()}
              max={9999}
              value={total}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isInteger(n) && n >= paid && n <= 9999) setTotal(n);
              }}
            />
          </label>
          <div className="row">
            <b>
              {paid > total
                ? "Check your balance · Increase total owed or undo extra cleared days"
                : total - paid + " left"}{" "}
              · {paid} cleared
            </b>
            {paid > 0 && (
              <button onClick={() => setPaid(paid - 1)}>Undo</button>
            )}
          </div>
        </>
      )}
    </article>
  );
}
