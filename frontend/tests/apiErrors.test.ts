// Run with:  yarn test   (plain Node — no Jest, no simulator)
import assert from "node:assert/strict";
import { test } from "node:test";

import { parseErrorDetail } from "../src/lib/apiErrors.ts";
import { singleFlight } from "../src/lib/singleFlight.ts";

test("string detail passes through", () => {
  assert.equal(parseErrorDetail("Email already registered", 400), "Email already registered");
});

test("422 array detail becomes a readable sentence", () => {
  const detail = [
    { loc: ["body", "password"], msg: "String should have at least 8 characters" },
    { loc: ["body", "email"], msg: "value is not a valid email address" },
  ];
  assert.equal(
    parseErrorDetail(detail, 422),
    "Password: String should have at least 8 characters. Email: value is not a valid email address",
  );
});

test("Value error prefix and underscores in field names are cleaned", () => {
  const detail = [{ loc: ["body", "new_password"], msg: "Value error, too common" }];
  assert.equal(parseErrorDetail(detail, 422), "New password: too common");
});

test("array without a field still yields the message", () => {
  assert.equal(parseErrorDetail([{ loc: [], msg: "field required" }], 422), "Field required");
});

test("missing or empty detail falls back by status", () => {
  assert.equal(parseErrorDetail(undefined, 429), "Too many attempts. Try again later.");
  assert.equal(parseErrorDetail([], 422), "Please check what you entered.");
  assert.equal(parseErrorDetail(null, 503), "The server had a problem. Try again in a moment.");
  assert.equal(parseErrorDetail(undefined), "Something went wrong");
});

test("singleFlight shares one run between concurrent callers", async () => {
  let runs = 0;
  const flight = singleFlight(async () => {
    runs += 1;
    await new Promise((r) => setTimeout(r, 10));
    return runs;
  });
  const [a, b, c] = await Promise.all([flight(), flight(), flight()]);
  assert.equal(runs, 1);
  assert.deepEqual([a, b, c], [1, 1, 1]);
  await flight();
  assert.equal(runs, 2, "a later call starts a fresh run");
});

test("singleFlight resets after a failure", async () => {
  let runs = 0;
  const flight = singleFlight(async () => {
    runs += 1;
    if (runs === 1) throw new Error("boom");
    return "ok";
  });
  await assert.rejects(flight(), /boom/);
  assert.equal(await flight(), "ok");
});
