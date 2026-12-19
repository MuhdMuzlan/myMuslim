import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  begin,
  rate,
  undo,
  finish,
  reviews,
  restore,
  evenings,
  parseCode,
  shareCode,
} from "../features/family-hafazan/plans/model.ts";

const fresh = {
  settings: initial,
  players: ["Reader 1", "Reader 2"],
  history: [],
  day: 0,
};
test("Guided plans distribute each passage once, through the last ayah", () => {
  const short = evenings(initial);
  assert.deepEqual(
    short.map((e) => [e.chapter, e.last, e.mode]),
    [
      [112, 4, "read"],
      [113, 5, "echo"],
      [114, 6, "recall"],
    ],
  );
  assert.equal(evenings({ ...initial, kind: "week" }).length, 7);
  const mulk = evenings({ ...initial, kind: "mulk" });
  assert.equal(mulk.length, 6);
  assert.equal(mulk.at(-1).last, 30);
  const custom = evenings({
    ...initial,
    kind: "custom",
    chapter: 2,
    first: 250,
    last: 286,
    size: 10,
  });
  assert.deepEqual(
    custom.map((e) => [e.first, e.last]),
    [
      [250, 259],
      [260, 269],
      [270, 279],
      [280, 286],
    ],
  );
});
test("Every reader gets a turn, even with more people than ayat, and starting roles rotate", () => {
  const g = begin(
    { ...fresh, players: ["A", "B", "C", "D", "E", "F"] },
    "read",
  );
  assert.deepEqual(
    g.round.turns.map((t) => t.reader),
    [0, 1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    g.round.turns.map((t) => t.verse),
    [1, 2, 3, 4, 1, 2],
  );
  assert.equal(begin({ ...fresh, day: 1 }, "echo").round.turns[0].reader, 1);
});
test("Mid-round reload preserves turns, undo restores the previous reader and finish is idempotent", () => {
  const g = begin(fresh, "read");
  assert.equal(finish(g), g);
  assert.equal(rate(g, "solo"), g);
  const resumed = restore(JSON.stringify(rate(g, "read")));
  assert.deepEqual(undo(resumed), g);
  let done = resumed;
  for (let i = 0; i < 3; i++) done = rate(done, "read");
  assert.equal(rate(done, "read"), done);
  assert.equal(finish(finish(done)).day, 1);
});
test("Family review belongs to the original reader and never advances the evening", () => {
  let g = begin(
    { ...fresh, settings: { ...initial, kind: "custom", last: 1 } },
    "echo",
  );
  g = finish(rate(rate(g, "help"), "solo"));
  assert.deepEqual(reviews(g), [{ reader: 0, chapter: 1, verse: 1 }]);
  const r = begin(g, "recall", true);
  assert.equal(r.round.turns[0].reader, 0);
  const saved = rate(r, "solo");
  assert.deepEqual(reviews(saved), []);
  assert.deepEqual(reviews(undo(saved)), reviews(g));
  assert.equal(finish(saved).day, 1);
  assert.equal(begin(g, "read"), g);
});
test("Shared templates exclude names and results and reject impossible passages", () => {
  const spec = {
    ...initial,
    kind: "custom",
    mode: "recall",
    chapter: 112,
    first: 2,
    last: 4,
    size: 2,
  };
  const code = shareCode({
    ...spec,
    players: ["Secret"],
    history: [{ rating: "help" }],
  });
  assert.equal(code, "custom.recall.112.2.4.2");
  assert.deepEqual(parseCode(code), spec);
  assert.equal(parseCode("custom.read.999.1.1.1"), undefined);
  for (const c of [
    "custom.read.112.1.5.2",
    "custom.echo.1.3.2.1",
    "custom.echo.1.2.3.0",
    "short.bad",
    "short.read.name",
  ])
    assert.equal(parseCode(c), undefined);
});
test("Damaged state never opens on an impossible turn", () => {
  const g = begin(fresh, "read");
  for (const bad of [
    { ...g, day: 7 },
    { ...g, players: ["One"] },
    { ...g, round: { ...g.round, index: 100 } },
    {
      ...g,
      round: { ...g.round, turns: [{ chapter: 112, verse: 9, reader: 0 }] },
    },
  ])
    assert.equal(restore(JSON.stringify(bad)), undefined);
});

test("Paused family sessions retain assisted turns for the correct reader", () => {
  const g = begin(fresh, "recall");
  const saved = restore(
    JSON.stringify({ ...rate(g, "assisted"), paused: true }),
  );
  assert.equal(saved.paused, true);
  assert.equal(saved.round.index, 1);
  assert.deepEqual(reviews(saved), [{ chapter: 112, verse: 1, reader: 0 }]);
  assert.deepEqual(reviews(undo(saved)), []);
  assert.equal(restore(JSON.stringify(g)).paused, undefined);
});
