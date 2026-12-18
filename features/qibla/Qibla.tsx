import { useState, useRef } from "react";
import { Popup } from "@/components/Popup";
import { Compass, Navigation2 } from "lucide-react";
export function Qibla() {
  const request = useRef(0);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [status, set] = useState(
    "Use GPS or enter coordinates for your current location.",
  );
  const r = Math.PI / 180,
    phi = Number(lat) * r,
    delta = (39.8262 - Number(lng)) * r;
  const y = Math.sin(delta),
    x = Math.cos(phi) * Math.tan(21.4225 * r) - Math.sin(phi) * Math.cos(delta);
  const bearing = (Math.atan2(y, x) / r + 360) % 360;
  const badLat = !!lat && !(Math.abs(Number(lat)) < 90);
  const badLng = !!lng && !(Math.abs(Number(lng)) <= 180);
  const valid =
    lat.trim() &&
    lng.trim() &&
    Math.abs(Number(lat)) < 90 &&
    Math.abs(Number(lng)) <= 180 &&
    Math.hypot(y, x) > 1e-9;
  function locate() {
    const id = ++request.current;
    const fail = () => {
      if (id === request.current)
        set("Location unavailable. Enter coordinates manually.");
    };
    if (!navigator.geolocation) return fail();
    setLat("");
    setLng("");
    set("Locating…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== request.current) return;
        setLat(String(coords.latitude));
        setLng(String(coords.longitude));
        set("Using device location");
      },
      fail,
      { timeout: 9000 },
    );
  }
  return (
    <Popup
      label={
        <>
          <Compass />
          Qibla
        </>
      }
      title="Qibla finder"
    >
      <p role="status">
        {valid
          ? "Qibla bearing " + bearing.toFixed(1) + "° from true north"
          : lat && lng && !badLat && !badLng
            ? "No unique bearing here. Check your coordinates."
            : status}
      </p>
      {valid ? (
        <div className="dial" aria-hidden="true">
          N
          <Navigation2
            style={{ transform: "rotate(" + bearing + "deg)" }}
            size={54}
          />
          {bearing.toFixed(1)}°
        </div>
      ) : null}
      <p>
        Align N with true north. The arrow shows the direction to Makkah. It
        does not rotate with the phone.
      </p>
      <button onClick={locate}>Use my location</button>
      <small>Your location stays on this device.</small>

      <label>
        Latitude
        <input
          type="number"
          step="any"
          value={lat}
          aria-invalid={badLat}
          aria-describedby="lat-tip"
          placeholder="3.1390"
          onChange={(e) => {
            request.current++;
            setLat(e.target.value);
            set("Manual location");
          }}
        />
      </label>
      <small id="lat-tip" role="status" className={badLat ? "field-error" : ""}>
        {badLat
          ? "Enter a latitude above −90 and below 90."
          : "Between −90° and 90°, excluding the poles."}
      </small>
      <label>
        Longitude
        <input
          type="number"
          step="any"
          value={lng}
          aria-invalid={badLng}
          aria-describedby="lng-tip"
          placeholder="101.6869"
          onChange={(e) => {
            request.current++;
            setLng(e.target.value);
            set("Manual location");
          }}
        />
      </label>
      <small id="lng-tip" role="status" className={badLng ? "field-error" : ""}>
        {badLng ? "Enter a longitude from −180 to 180." : "From −180° to 180°."}
      </small>
      <a
        className="official-source"
        href="https://www.e-solat.gov.my/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Official JAKIM e-Solat portal ↗
      </a>
    </Popup>
  );
}
