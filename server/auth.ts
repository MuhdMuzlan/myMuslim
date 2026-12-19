import { Pool } from "pg";
import { betterAuth } from "better-auth";

const globals = globalThis as typeof globalThis & { myPool?: Pool };
export const db = (globals.myPool ??= new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 8,
  connectionTimeoutMillis: 5000,
}));
export const configured = !!(
  process.env.DATABASE_URL &&
  process.env.BETTER_AUTH_URL &&
  process.env.BETTER_AUTH_SECRET
);
const mail = !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
async function send(to: string, subject: string, url: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [to],
      subject,
      text:
        subject +
        "\n\n" +
        url +
        "\n\nIgnore this message if you did not request it.",
    }),
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw Error("Email delivery failed");
}
function makeAuth() {
  return betterAuth({
    database: db,
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    rateLimit: { enabled: true, storage: "database" },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: mail,
      revokeSessionsOnPasswordReset: true,
      ...(mail
        ? {
            sendResetPassword: async ({ user, url }) =>
              send(user.email, "Reset your myMuslim password", url),
          }
        : {}),
    },
    ...(mail
      ? {
          emailVerification: {
            sendOnSignUp: true,
            autoSignInAfterVerification: true,
            sendVerificationEmail: async ({ user, url }) =>
              send(user.email, "Verify your myMuslim email", url),
          },
        }
      : {}),
    user: { deleteUser: { enabled: true } },
  });
}
let singleton: ReturnType<typeof makeAuth> | undefined;
export function auth() {
  if (!configured) throw Error("Accounts unavailable");
  return (singleton ??= makeAuth());
}
export const emailEnabled = mail;
export function isRegistrationOpen(
  env: Record<string, string | undefined> = process.env,
) {
  const ready = !!(
    env.DATABASE_URL &&
    env.BETTER_AUTH_URL &&
    env.BETTER_AUTH_SECRET
  );
  if (!ready) return false;
  if (env.RESEND_API_KEY && env.MAIL_FROM) return true;
  if (env.ALLOW_UNVERIFIED_SIGNUP === "true") return true;
  try {
    return ["localhost", "127.0.0.1"].includes(
      new URL(env.BETTER_AUTH_URL!).hostname,
    );
  } catch {
    return false;
  }
}
export const registrationOpen = isRegistrationOpen();
