import assert from "node:assert/strict";
import test from "node:test";

import { SWARA, tipSource } from "../src/lib/swara.ts";
import { act, ACTS, bestSide, cite, findActs, verdict } from "../src/lib/swaraActs.ts";

const SIDES = ["left", "right", "both"] as const;
const first = (q: string) => findActs(q)[0]?.key;

test("every tip and activity is backed by the books for its side", () => {
  for (const side of SIDES) {
    for (const t of [...SWARA[side].tips, ...SWARA[side].activities]) {
      for (const key of t.acts) {
        const against = side === "both" && !!act(key).notBoth;
        assert.ok(against || ["yes", "most"].includes(verdict(act(key), side)), `${side}: ${t.text} (${key})`);
      }
      assert.notEqual(tipSource(t, side), "", t.text);
    }
  }
});

test("the app stays off the subjects it leaves out", () => {
  const out = ["medicine", "sex", "gamble", "alcohol", "marry", "bowels", "pee"];
  for (const side of SIDES) for (const t of [...SWARA[side].tips, ...SWARA[side].activities]) assert.ok(!t.acts.some((k) => out.includes(k)), t.text);
});

test("tips fit the widget's two lines", () => {
  for (const side of SIDES) for (const t of SWARA[side].tips) assert.ok(t.text.length <= 50, t.text);
});

test("act keys are unique and every reference is a verse or a page", () => {
  assert.equal(new Set(ACTS.map((a) => a.key)).size, ACTS.length);
  const limit = { SS: 395, MB: 103, RA: 16, SV: 62 };
  for (const a of ACTS) {
    for (const [book, ref] of [...a.says.map((s) => [s[0], s[2]] as const), ...(a.notBoth ?? [])]) {
      for (const n of ref.split(", ")) assert.ok(+n > 0 && +n <= limit[book], `${a.key} ${book} ${ref}`);
    }
  }
});

test("verdicts follow the count of books", () => {
  assert.equal(verdict(act("exercise"), "right"), "yes");
  assert.equal(verdict(act("exercise"), "left"), "no");
  assert.equal(verdict(act("eat"), "right"), "most");
  assert.equal(verdict(act("music"), "left"), "split");
  assert.equal(verdict(act("yoga"), "left"), "few");
  assert.equal(verdict(act("decide"), "left"), "unsaid");
  assert.equal(bestSide(act("music")), null);
  assert.equal(bestSide(act("journey")), "left");
});

test("sources are cited by verse and page", () => {
  assert.equal(cite(["friends"], "left"), "Shiva Swarodaya v. 104, 106 · Rangacharya p. 10 · Sivananda p. 32, 48");
  assert.equal(cite(["journey"], "both"), "Shiva Swarodaya v. 133");
  assert.equal(tipSource({ text: "", acts: ["stop"], from: "SV" }, "both"), "Sivananda p. 24");
  assert.equal(tipSource({ text: "", acts: ["eat"] }, "right"), "Shiva Swarodaya v. 121, 122 · Rangacharya p. 12 · books differ");
});

test("plain questions find the right act", () => {
  assert.equal(first("Can I go for a run now?"), "exercise");
  assert.equal(first("should I take a cold shower"), "coldbath");
  assert.deepEqual(findActs("should I take a cold shower").map((a) => a.key), ["coldbath"]);
  assert.equal(first("I have a job interview at 3"), "boss");
  assert.equal(first("Time for lunch?"), "eat");
  assert.equal(first("I want to learn a language"), "begin");
  assert.equal(first("study for my maths exam"), "study");
  assert.deepEqual(findActs("will it go well"), []);
});
