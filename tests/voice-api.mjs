import test from "node:test";
import assert from "node:assert/strict";
import {
  detectCloudProvider,
  allowRecitationRequest,
} from "../features/voice/cloud.ts";

test("detectCloudProvider prefers OPENAI_API_KEY, then GEMINI_API_KEY, else null", () => {
  assert.equal(detectCloudProvider({}), null);
  assert.equal(detectCloudProvider({ GEMINI_API_KEY: "gem" }), "gemini");
  assert.equal(
    detectCloudProvider({ OPENAI_API_KEY: "oa", GEMINI_API_KEY: "gem" }),
    "openai",
  );
});

test("allowRecitationRequest enforces per-user rolling 60s window limit", () => {
  const uid = "user-rate-test";
  const t0 = 1_700_000_000_000;
  for (let i = 0; i < 30; i++) {
    assert.equal(allowRecitationRequest(uid, t0 + i * 100, 30), true);
  }
  assert.equal(allowRecitationRequest(uid, t0 + 5000, 30), false);
  assert.equal(allowRecitationRequest(uid, t0 + 61_000, 30), true);
});
