import { useEffect, useState, useRef, createContext, useContext } from "react";
import { Bell, X } from "lucide-react";
import { useSaved } from "../useSaved";
import { api } from "../account/storage";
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
    try {
      await api("notifications", {
        action: "unsubscribe",
        endpoint: sub.endpoint,
      });
    } finally {
      await sub.unsubscribe().catch(() => {});
    }
  }
}
const Context = createContext({
  permission: "Checking…",
  guidance: "",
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
  const [permission, status] = useState("Checking…");
  const [guidance, guide] = useState("");
  useEffect(() => {
    function inspect() {
      const ok = supported();
      const value = ok ? Notification.permission : "unsupported";
      status(
        value === "granted"
          ? "Allowed"
          : value === "denied"
            ? "Blocked"
            : value === "default"
              ? "Not requested"
              : "Unavailable",
      );
      guide(
        !window.isSecureContext
          ? "Open the HTTPS version to enable alerts."
          : !ok
            ? "Use a browser with Web Push. On iPhone or iPad, add myMuslim to the Home Screen and open it there."
            : value === "denied"
              ? "Allow notifications in your browser’s site settings, then reopen myMuslim."
              : !profile
                ? "Sign in to set up background notifications. In-app reminders work for guests."
                : !publicKey
                  ? "The server needs Web Push keys before you can subscribe."
                  : "Choose prayer alerts, save and send a test to check this device.",
      );
    }
    inspect();
    window.addEventListener("focus", inspect);
    return () => window.removeEventListener("focus", inspect);
  }, [profile, publicKey]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, enable] = useState(false);
  const [available, allow] = useState(false);
  const [busy, wait] = useState(false);
  const [family, setFamily] = useState(false),
    [familySaved, saveFamily] = useState(false);
  const [returnToAlerts, returnAfterLogin] = useState(false);
  const [failed, fail] = useState(false);
  const [checking, loading] = useState(!!profile);
  const [attempt, retry] = useState(0);
  const [included, include] = useState(false);
  function open() {
    setFamily(familySaved);
    set("");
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
    if (setup !== "alerts") return;
    url.searchParams.delete("setup");
    history.replaceState(history.state, "", url);
    open();
  }, [profile]);
  const [message, set] = useState("");
  const [prayers, check] = useState(false);
  const [start, from] = useState(""),
    [end, to] = useState("");
  const [saved, remember] = useState(["", ""]);
  const quiet = (t: string) => {
    const [a, b] = saved;
    return (
      !!profile &&
      active &&
      included &&
      !!a &&
      !!b &&
      (a < b ? t >= a && t < b : t >= a || t < b)
    );
  };
  useEffect(() => {
    if (!profile) {
      enable(false);
      allow(false);
      loading(false);
      fail(false);
      include(false);
      saveFamily(false);
      remember(["", ""]);
      return;
    }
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
    if (!family && !(prayers && zone))
      throw Error("Select prayer or Tadarus alerts first.");
    if ((await Notification.requestPermission()) !== "granted") {
      status(
        Notification.permission === "denied" ? "Blocked" : "Not requested",
      );
      throw Error("Allow notifications in browser settings, then retry.");
    }
    status("Allowed");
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
        permission,
        guidance,
        active,
        checking,
        failed,
        familyOn: active && familySaved,
        prayerOn: active && included,
        returnToAlerts,
        quiet,
        open: () => open(),
        review: () => open(),
      }}
    >
      {children}
      <div className="muslim alert-layer">
        <dialog ref={dialog} aria-label="Notification settings">
          <div className="row">
            <h2>Adzan &amp; Tadarus alerts</h2>
            <button aria-label="Close" onClick={() => dialog.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <>
            {!profile ? (
              <>
                <p>
                  Sign in to enable background Web Push alerts for Adzan prayer
                  times and Tadarus group updates on this device. You can keep
                  using in-app reminders as a guest. Background notifications do
                  not automatically play a recording.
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
              <p>{guidance}</p>
            ) : (
              <>
                <p>
                  {active
                    ? "Background push alerts are enabled on this device."
                    : "Enable background push alerts for Adzan prayer times and Tadarus groups."}{" "}
                  Test alerts bypass quiet hours.
                </p>
                <p>
                  These notifications use your device’s alert sound. Open
                  myMuslim to play the Adzan.
                </p>
                <label className="checkline choice">
                  <input
                    type="checkbox"
                    checked={!!zone && prayers}
                    disabled={!zone}
                    onChange={(e) => check(e.target.checked)}
                  />
                  <span>
                    Adzan prayer alerts{zone ? " · " + zone : ""}
                    <small>
                      {zone
                        ? "Follows your Adzan prayer selection & timing · Malaysia time"
                        : "Choose your prayer area first"}
                    </small>
                  </span>
                </label>
                {!zone && (
                  <a
                    href="/prayer-times"
                    onClick={() => dialog.current?.close()}
                  >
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
                    Tadarus group alerts
                    <small>
                      Surah Night starts and juz handoff requests · No names or
                      ayat on the lock screen
                    </small>
                  </span>
                </label>
                <small>
                  Device quiet hours apply to all background alerts. Your Adzan
                  quiet hours also apply to prayer reminders.
                </small>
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
        "Background notification settings · " +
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
