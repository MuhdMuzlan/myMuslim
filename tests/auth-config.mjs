import test from "node:test";
import assert from "node:assert/strict";
import { isRegistrationOpen } from "../server/auth.ts";

const base = {
  DATABASE_URL: "postgresql://user:pass@db.example/app",
  BETTER_AUTH_URL: "https://mymuslim.vercel.app",
  BETTER_AUTH_SECRET: "a-sufficiently-long-secret-value",
};

test("isRegistrationOpen requires core auth config", () => {
  assert.equal(
    isRegistrationOpen({ ALLOW_UNVERIFIED_SIGNUP: "true" }),
    false,
  );
});

test("isRegistrationOpen stays closed on HTTPS without email or opt-in flag", () => {
  assert.equal(isRegistrationOpen(base), false);
  assert.equal(
    isRegistrationOpen({ ...base, ALLOW_UNVERIFIED_SIGNUP: "false" }),
    false,
  );
  assert.equal(
    isRegistrationOpen({ ...base, ALLOW_UNVERIFIED_SIGNUP: "1" }),
    false,
  );
});

test("isRegistrationOpen opens on HTTPS when ALLOW_UNVERIFIED_SIGNUP=true", () => {
  assert.equal(
    isRegistrationOpen({ ...base, ALLOW_UNVERIFIED_SIGNUP: "true" }),
    true,
  );
});

test("isRegistrationOpen opens on HTTPS when transactional email is configured", () => {
  assert.equal(
    isRegistrationOpen({
      ...base,
      RESEND_API_KEY: "re_test_key",
      MAIL_FROM: "myMuslim <hello@example.com>",
    }),
    true,
  );
});

test("isRegistrationOpen opens automatically on localhost and 127.0.0.1", () => {
  assert.equal(
    isRegistrationOpen({ ...base, BETTER_AUTH_URL: "http://localhost:3217" }),
    true,
  );
  assert.equal(
    isRegistrationOpen({ ...base, BETTER_AUTH_URL: "http://127.0.0.1:3217" }),
    true,
  );
});
