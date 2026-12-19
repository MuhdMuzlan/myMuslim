import { useState, useEffect } from "react";
import { Popup } from "@/components/Popup";
import { useAccount } from "./Session";
import { api, guestEntries } from "./storage";
import { disable, useAlerts } from "../notifications/Notifications";
export function Account() {
  const { profile, configured, emailEnabled, registrationOpen } = useAccount();
  const alerts = useAlerts();
  const [mode, setMode] = useState("Sign in");
  const [message, set] = useState("");
  const [reset, token] = useState("");
  const [waiting, wait] = useState(false);
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("token");
    if (t) {
      token(t);
      setMode("Set password");
      history.replaceState(null, "", location.pathname);
    }
  }, []);
  async function run(action: () => Promise<void>) {
    wait(true);
    set("");
    try {
      await action();
    } catch (e) {
      set(e instanceof Error ? e.message : "Please retry");
    } finally {
      wait(false);
    }
  }
  const form = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const email = data.get("email"),
          password = data.get("password"),
          name = data.get("name");
        run(async () => {
          if (mode === "Request reset") {
            await api("auth/request-password-reset", {
              email,
              redirectTo: location.origin + "/",
            });
            set("Check your email for a reset link if registered.");
            return;
          }
          if (mode === "Set password") {
            await api("auth/reset-password", {
              token: reset,
              newPassword: password,
            });
            location.replace("/");
            return;
          }
          const callbackURL = alerts.returnToAlerts
            ? "/?setup=alerts#ibadah"
            : "/?setup=review";
          const result = await api(
            mode === "Sign in" ? "auth/sign-in/email" : "auth/sign-up/email",
            { email, password, name: name || undefined, callbackURL },
          );
          if (!result.token && emailEnabled) {
            set("Check your email to verify your account.");
            return;
          }
          location.replace(callbackURL);
        });
      }}
    >
      {mode === "Create account" && (
        <label>
          Display name
          <input name="name" maxLength={60} required />
        </label>
      )}
      {mode !== "Set password" && (
        <label>
          Email
          <input type="email" name="email" required autoComplete="email" />
        </label>
      )}
      {mode !== "Request reset" && (
        <label>
          Password
          <input
            type="password"
            name="password"
            minLength={12}
            required
            autoComplete={
              mode === "Sign in" ? "current-password" : "new-password"
            }
          />
        </label>
      )}
      <button disabled={waiting}>{mode}</button>
    </form>
  );
  return (
    <div className="account">
      {reset && (
        <article className="box">
          {form}
          <p role="status">{message}</p>
        </article>
      )}
      <Popup
        title={profile ? "Your account" : "Account sync"}
        label={
          profile ? (
            <>
              <span className="account-name">
                {profile.name.split(" ")[0]} ·{" "}
              </span>
              Account
            </>
          ) : (
            "Sign in"
          )
        }
      >
        {!configured ? (
          <p>Accounts are unavailable. Guest progress stays on this device.</p>
        ) : profile ? (
          <>
            <p>{profile.email}</p>
            <small>Account ID · {profile.id}</small>

            <p>
              Choose reminders individually. Other guest progress fills missing
              categories only.
            </p>
            <button
              onClick={(e) => {
                e.currentTarget.closest("dialog")?.close();
                alerts.review();
              }}
            >
              Review guest reminders
            </button>
            <button
              disabled={waiting}
              onClick={() =>
                run(async () => {
                  if (
                    confirm(
                      "Import missing guest progress, excluding reminders?",
                    )
                  ) {
                    const result = await api("account", guestEntries(), "PUT");
                    alert(
                      "Imported " +
                        result.imported +
                        " records." +
                        (result.skipped
                          ? " Your existing Qada balance was kept."
                          : ""),
                    );
                    location.reload();
                  }
                })
              }
            >
              Import other guest progress
            </button>
            <button
              onClick={() =>
                run(async () => {
                  const data = await api("account");
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob(
                      [
                        JSON.stringify(
                          {
                            profile,
                            records: data.records,
                            circle: await api("circle", { action: "read" }),
                          },
                          null,
                          2,
                        ),
                      ],
                      { type: "application/json" },
                    ),
                  );
                  a.download = "myMuslim.json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                })
              }
            >
              Export data
            </button>
            <button
              disabled={waiting}
              onClick={() =>
                run(async () => {
                  await disable().catch(() => {});
                  await api("auth/sign-out", {});
                  location.reload();
                })
              }
            >
              Sign out
            </button>
            <details>
              <summary>Delete account</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const password = new FormData(e.currentTarget).get(
                    "password",
                  );
                  run(async () => {
                    if (
                      confirm(
                        "Permanently delete your account, synced data and any circle you own?",
                      )
                    ) {
                      await api("auth/delete-user", { password });
                      location.replace("/");
                    }
                  });
                }}
              >
                <label>
                  Confirm password
                  <input name="password" type="password" required />
                </label>
                <button>Delete permanently</button>
              </form>
            </details>
          </>
        ) : (
          <>
            <p>
              Sync progress across devices. You can import guest data after
              signing in.
            </p>
            {!registrationOpen && (
              <p>
                Registration is closed. Guests can read, practise and use Family
                Hafazan on this device. Existing members can sign in below.
              </p>
            )}
            {!reset && form}
            {registrationOpen && (
              <button
                onClick={() => {
                  setMode(mode === "Sign in" ? "Create account" : "Sign in");
                  set("");
                }}
              >
                {mode === "Sign in" ? "Create account" : "Back to sign in"}
              </button>
            )}
            {emailEnabled && (
              <button onClick={() => setMode("Request reset")}>
                Forgot password?
              </button>
            )}
          </>
        )}
        <p role="status">{message}</p>
      </Popup>
    </div>
  );
}
