import assert from "node:assert/strict";
import test from "node:test";

import { alsoSaid, LEFT_OUT, SWARA, tipSource, tipTopics } from "../src/lib/swara.ts";
import { act, ACTS, bestSide, cite, verdict } from "../src/lib/swaraActs.ts";

const SIDES = ["left", "right", "both"] as const;
const lines = (side: (typeof SIDES)[number]) => [...SWARA[side].tips, ...SWARA[side].activities, SWARA[side].brief];

test("every tip, activity and brief is backed by the books for its side", () => {
  for (const side of SIDES) {
    for (const t of lines(side)) {
      for (const key of t.acts) {
        const against = side === "both" && !!act(key).notBoth;
        assert.ok(against || ["yes", "most"].includes(verdict(act(key), side)), `${side}: ${t.text} (${key})`);
      }
      assert.notEqual(tipSource(t, side), "", t.text);
    }
  }
});

test("the app stays off the subjects it leaves out", () => {
  for (const side of SIDES) for (const t of lines(side)) assert.ok(!t.acts.some((k) => LEFT_OUT.includes(k)), t.text);
});

test("a line that is only near what a book says does not claim more", () => {
  for (const side of SIDES) for (const t of SWARA[side].tips) assert.equal(tipSource(t, side).startsWith("In line with "), !!t.near, t.text);
  assert.equal(tipSource({ text: "", acts: ["calm"], near: true }, "left"), "In line with Shiva Swarodaya v. 60, 104");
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

test("the Tips tab holds every line that can follow a log, once", () => {
  for (const side of SIDES) {
    const shown = tipTopics(side).flatMap((g) => g.lines);
    assert.deepEqual(shown.flatMap((l) => l.texts).sort(), SWARA[side].tips.map((t) => t.text).sort());
    assert.ok([...shown, ...alsoSaid(side)].every((l) => l.source));
  }
});

test("the Tips tab names the other side exactly where the tooltip says the books differ", () => {
  for (const side of SIDES) {
    const shown = new Map(tipTopics(side).flatMap((g) => g.lines).flatMap((l) => l.texts.map((t) => [t, l] as const)));
    for (const t of SWARA[side].tips) {
      assert.equal(shown.get(t.text)!.other.length > 0, tipSource(t, side).endsWith("books differ"), t.text);
    }
  }
  const eat = tipTopics("right").flatMap((g) => g.lines).find((l) => l.texts[0].startsWith("Eat now"))!;
  assert.deepEqual(eat.other, ["Left instead: Sivananda p. 42, 43"]);
});

test("the Tips tab holds every act but the ones left out", () => {
  const shown = new Set(SIDES.flatMap((side) => [...SWARA[side].tips.flatMap((t) => t.acts.map((k) => act(k).name)), ...alsoSaid(side).flatMap((l) => l.texts)]));
  for (const a of ACTS) assert.equal(shown.has(a.name), !LEFT_OUT.includes(a.key), a.name);
});
