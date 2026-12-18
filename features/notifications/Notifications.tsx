import { useEffect, useState, useRef, createContext, useContext } from "react";
import { Bell, X } from "lucide-react";
import { Review } from "../reminders/Review";
import { guestReminders, missing } from "../reminders/merge";
import { useSaved } from "../useSaved";
import { api, read } from "../account/storage";
import { useAccount } from "../account/Session";
function supported() {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}
async function subscription() {
  if (!supported()) return null;
  return (
    await navigator.serviceWorker.getRegistration()
  )?.pushManager.getSubscription();
}
export async function disable() {
  const sub = await subscription();
  if (sub) {
    await api("notifications", {
      action: "unsubscribe",
      endpoint: sub.endpoint,
    });
    await sub.unsubscribe();
  }
}
const Context = createContext({
  active: false,
  checking: false,
  failed: false,
  familyOn: false,
  prayerOn: false,
  returnToAlerts: false,
  review: () => {},
  open: () => {},
  quiet: (_time: string): boolean => false,
});
export const useAlerts = () => useContext(Context);
export function AlertCenter({ children }: { children: React.ReactNode }) {
  const [area] = useSaved<{ zone: string } | null>("location", null);
  const zone = area?.zone;
  const { publicKey, profile } = useAccount();
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, enable] = useState(false),
    [available, allow] = useState(false),
    [busy, wait] = useState(false);
  const [prompt, ask] = useState(false);
  const [family, setFamily] = useState(false),
    [familySaved, saveFamily] = useState(false);
  const [reviewing, review] = useState(false);
  const [returnToAlerts, returnAfterLogin] = useState(false);
  const [failed, fail] = useState(false);
  const [checking, loading] = useState(!!profile);
  const [attempt, retry] = useState(0);
  const [summary, report] = useState("");
  const [included, include] = useState(false);
  function open(asReview = false) {
    ask(false);
    review(asReview);
    setFamily(familySaved);
    set("");
    report("");
    check(included);
    from(saved[0]);
    to(saved[1]);
    dialog.current?.showModal();
    if (failed) retry((n) => n + 1);
  }
  useEffect(() => {
    if (!profile) return;
    const url = new URL(location.href);
    const setup = url.searchParams.get("setup");
    if (setup !== "alerts" && setup !== "review") return;
    url.searchParams.delete("setup");
    history.replaceState(history.state, "", url);
    const hasGuests =
      missing(JSON.parse(read("myMuslim:goals") || "[]"), guestReminders())
        .length > 0;
    if (hasGuests || setup === "alerts") {
      open();
      ask(hasGuests);
    }
  }, [profile]);
  const [message, set] = useState("");
  const [prayers, check] = useState(false);
  const [start, from] = useState(""),
    [end, to] = useState("");
  const [saved, remember] = useState(["", ""]);
  const quiet = (t: string) => {
    const [a, b] = saved;
    return !!a && !!b && (a < b ? t >= a && t < b : t >= a || t < b);
  };
  useEffect(() => {
    if (!profile) return;
    let live = true;
    const refresh = async () => {
      loading(true);
      fail(false);
      if (!supported() || Notification.permission === "denied" || !publicKey) {
        loading(false);
        allow(false);
        enable(false);
        return;
      }
      allow(true);
      const sub = await subscription();
      const state =
        sub &&
        (await api("notifications", {
          action: "status",
          endpoint: sub.endpoint,
        }));
      if (live) {
        enable(!!state && Notification.permission === "granted");
        loading(false);
        saveFamily(!!state?.family);
        setFamily(!!state?.family);
        include(state?.prayers ?? false);
        check(state?.prayers ?? false);
        from(state?.quiet_start || "");
        to(state?.quiet_end || "");
        remember([state?.quiet_start || "", state?.quiet_end || ""]);
      }
    };
    const run = () =>
      refresh().catch(() => {
        if (live) {
          loading(false);
          fail(true);
          enable(false);
        }
      });
    const focus = () => {
      if (!dialog.current?.open) run();
    };
    run();
    window.addEventListener("focus", focus);
    return () => {
      live = false;
      window.removeEventListener("focus", focus);
    };
  }, [profile, publicKey, attempt]);
  async function act(fn: () => Promise<string>) {
    wait(true);
    set("");
    try {
      set(await fn());
    } catch (e) {
      set((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function save() {
    if (!publicKey || !supported()) throw Error("Web Push unavailable");
    if (!!start !== !!end || (start && start === end))
      throw Error("Set two different quiet times or clear both.");
    if ((await Notification.requestPermission()) !== "granted")
      throw Error("Permission not granted. Use calendar alerts instead.");
    await navigator.serviceWorker.register("/sw.js");
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(Error("Could not start alerts. Please reload.")),
          12000,
        ),
      ),
    ]);
    const sub =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      }));
    await api("notifications", {
      ...sub.toJSON(),
      start: start || null,
      end: end || null,
      family,
      prayers: prayers && !!zone,
    });
    enable(true);
    saveFamily(family);
    include(prayers && !!zone);
    remember([start, end]);
    return "Preferences saved on this device.";
  }
  async function test() {
    const sub = await subscription();
    if (!sub) throw Error("Enable alerts first.");
    await api("notifications", { action: "test", endpoint: sub.endpoint });
    return "Test sent. Check your device notifications.";
  }
  return (
    <Context.Provider
      value={{
        active,
        checking,
        failed,
        familyOn: active && familySaved,
        prayerOn: active && included,
        returnToAlerts,
        quiet,
        open: () => open(),
        review: () => open(true),
      }}
    >
      {children}
      <div className="muslim alert-layer">
        <dialog
          ref={dialog}
          aria-label={
            reviewing ? "Review guest reminders" : "Notification settings"
          }
        >
          <div className="row">
            <h2>{reviewing ? "Review guest reminders" : "Notifications"}</h2>
            <button aria-label="Close" onClick={() => dialog.current?.close()}>
              <X size={18} />
            </button>
          </div>
          {prompt ? (
            <>
              <p>
                There are guest reminders on this browser. Review them privately
                before copying any into your account.
              </p>
              <button
                className="primary-alert"
                onClick={() => {
                  ask(false);
                  review(true);
                }}
              >
                Review reminders
              </button>
              <button onClick={() => ask(false)}>Skip to settings</button>
            </>
          ) : reviewing ? (
            <Review
              finish={(text) => {
                report(text);
                review(false);
                dialog.current?.scrollTo(0, 0);
              }}
            />
          ) : (
            <>
              {summary && (
                <p className="privacy-note" role="status">
                  {summary}
                </p>
              )}
              {!profile ? (
                <>
                  <p>
                    Sign in for device alerts. You can choose which guest
                    reminders to copy and confirm your district in your account.
                    As a guest, use the calendar button next to a reminder or
                    event to import an alert.
                  </p>
                  <button
                    onClick={() => {
                      returnAfterLogin(true);
                      dialog.current?.close();
                      document
                        .querySelector<HTMLButtonElement>(".account > button")
                        ?.click();
                    }}
                  >
                    Sign in
                  </button>
                </>
              ) : checking ? (
                <p role="status">Checking this device…</p>
              ) : failed ? (
                <>
                  <p role="alert">
                    Unable to check alerts. Check your connection.
                  </p>
                  <button onClick={() => retry((n) => n + 1)}>Retry</button>
                </>
              ) : !available ? (
                <p>
                  Push is unavailable here. Check browser permissions or use
                  calendar alerts. On iPhone, open the app from your Home
                  Screen.
                </p>
              ) : (
                <>
                  <p>
                    {active
                      ? "Daily reminders and saved events are enabled on this device."
                      : "Enable alerts for daily reminders and saved events."}{" "}
                    Test alerts bypass quiet hours.
                  </p>
                  <label className="checkline choice">
                    <input
                      type="checkbox"
                      checked={!!zone && prayers}
                      disabled={!zone}
                      onChange={(e) => check(e.target.checked)}
                    />
                    <span>
                      Prayer alerts{zone ? " · " + zone : ""}
                      <small>
                        {zone
                          ? "Five daily prayers · Malaysia time"
                          : "Choose your district first"}
                      </small>
                    </span>
                  </label>
                  {!zone && (
                    <a href="/#ibadah" onClick={() => dialog.current?.close()}>
                      Go to prayer area
                    </a>
                  )}
                  <label className="checkline choice">
                    <input
                      type="checkbox"
                      checked={family}
                      onChange={(e) => setFamily(e.target.checked)}
                    />
                    <span>
                      Family alerts
                      <small>
                        Surah Night starts and handoff requests · No names or
                        ayat on the lock screen
                      </small>
                    </span>
                  </label>
                  <div className="row quiet">
                    <label>
                      Quiet from (MYT)
                      <input
                        type="time"
                        value={start}
                        onChange={(e) => from(e.target.value)}
                      />
                    </label>
                    <label>
                      Until (MYT)
                      <input
                        type="time"
                        value={end}
                        onChange={(e) => to(e.target.value)}
                      />
                    </label>
                  </div>
                  <button
                    className="primary-alert"
                    disabled={busy}
                    onClick={() => act(save)}
                  >
                    {active ? "Save preferences" : "Enable alerts"}
                  </button>
                  {active && (
                    <div className="row alert-actions">
                      <button disabled={busy} onClick={() => act(test)}>
                        Send test alert
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          act(async () => {
                            await disable();
                            enable(false);
                            saveFamily(false);
                            setFamily(false);
                            include(false);
                            check(false);
                            return "Disabled on this device.";
                          })
                        }
                      >
                        Disable alerts
                      </button>
                    </div>
                  )}
                </>
              )}
              <p role="status">{busy ? "Working…" : message}</p>
            </>
          )}
        </dialog>
      </div>
    </Context.Provider>
  );
}
export function AlertButton() {
  const { active, open, failed, checking } = useAlerts();
  return (
    <button
      className="bell"
      aria-label={
        "Notification settings · " +
        (failed
          ? "Unable to check"
          : checking
            ? "Checking"
            : active
              ? "On"
              : "Off")
      }
      onClick={open}
    >
      <Bell size={20} />
      {active && <i />}
    </button>
  );
}
