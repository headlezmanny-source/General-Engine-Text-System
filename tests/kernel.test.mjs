import test from "node:test";
import assert from "node:assert/strict";
import { Queue, next } from "../packages/core/queue.ts";
import { Engine } from "../packages/core/engine.ts";
import { readPackage, canonical } from "../packages/core/schema.ts";
import { sample, start } from "../packages/lab/load.mjs";
const raw = sample();
function variant(fn) {
  const g = JSON.parse(raw);
  fn(g);
  return JSON.stringify(g);
}
test("scheduler time, priority, seq and cancellation", () => {
  const q = new Queue();
  for (const [at, priority, seq] of [
    [3, 0, 1],
    [2, 1, 2],
    [2, 0, 4],
    [2, 0, 3],
    [1, 1, 5],
  ])
    q.push({ at, priority, seq });
  assert.equal(q.cancel(5), true);
  assert.equal(q.cancel(5), false);
  assert.deepEqual(
    Array.from({ length: 4 }, () => q.pop().seq),
    [3, 4, 2, 1],
  );
  assert.equal(q.pop(), undefined);
});
test("queue refuses overflow without losing events", () => {
  const q = new Queue();
  for (let seq = 0; seq < 10000; seq++) q.push({ seq, at: seq, priority: 0 });
  assert.throws(() => q.push({}), /LIMIT/);
  assert.equal(q.size, 10000);
});
test("LCG fixed vectors and order-neutral keys", () => {
  assert.equal(next(0), 1013904223);
  assert.equal(next(42), 1083814273);
  assert.equal(canonical({ b: 1, a: 2 }), canonical({ a: 2, b: 1 }));
});
test("manual and utility go through identical bounds and cost checks", async () => {
  const w = await start(30);
  for (const id of ["you:1", "unit:1"]) {
    assert.throws(() => w.intent(id, "buy"), /INTENT/);
    w.intent(id, "goFarm");
    assert.throws(() => w.intent(id, "goHome"), /INTENT/);
  }
  w.advance(8);
  assert.ok(w.at("farm").includes("you:1"));
  assert.ok(w.at("farm").includes("unit:1"));
  assert.ok(!w.at("home").includes("you:1"));
  assert.equal(w.inspect("you:1").values.hunger, 4);
  w.intent("you:1", "harvest");
  assert.equal(w.inspect("you:1").values.energy, 3);
  w.advance(28);
  assert.equal(w.inspect("you:1").values.coins, 6);
  assert.equal(
    w.options("you:1").find((x) => x.action === "harvest").reason,
    "cooldown",
  );
});
test("last item is reserved once and cannot be double-spent", async () => {
  const data = variant((g) => {
    g.world.food = 1;
    for (const p of g.groups) {
      p.at = "market";
      p.values.hunger = 6;
      p.count = 1;
    }
  });
  const w = await Engine.open(data);
  w.intent("you:1", "buy");
  const before = w.save();
  assert.throws(() => w.intent("unit:1", "buy"), /INTENT/);
  assert.equal(w.save(), before);
  w.advance(10);
  assert.equal(w.stats.counts.buy, 1);
  assert.equal(w.inspect("unit:1").values.coins, 3);
});
test("rolled back trigger cancels previous writes and movement, preserves start charge", async () => {
  const data = variant((g) => {
    g.groups.length = 1;
    g.actions.find((a) => a.id === "goFarm").cost = { coins: 1 };
    g.rules.push({
      id: "conflict",
      on: "goFarm",
      when: [],
      effects: [
        ["food", "add", 5],
        ["food", "add", 1],
        ["energy", "add", 50],
      ],
    });
  });
  const w = await Engine.open(data);
  w.intent("you:1", "goFarm");
  w.advance(8);
  assert.deepEqual(w.inspect("you:1").values, {
    coins: 2,
    hunger: 3,
    energy: 6,
    solitude: 2,
  });
  assert.equal(w.stats.world.food, 30);
  assert.equal(w.inspect("you:1").at, "home");
  assert.equal(w.history().at(-1).kind, "rollback");
});
test("idle wakeup after intervention survives restore", async () => {
  const data = variant((g) => {
    g.spread = 1;
    g.groups[1].actions = ["goMarket"];
    g.groups[1].values.hunger = 6;
    g.world.food = 0;
  });
  const w = await Engine.open(data);
  w.advance(0);
  const copy = await Engine.open(data, 0, w.save());
  for (const x of [w, copy]) {
    assert.equal(x.inspect("unit:1").pending.at, 6);
    x.intervene("food", 3);
    x.advance(0);
    assert.equal(x.inspect("unit:1").pending.action, "goMarket");
  }
  assert.deepEqual(w.snapshot(), copy.snapshot());
});
test("stable tie break and bounded explanation", async () => {
  const data = variant((g) => {
    g.spread = 1;
    g.groups[1].actions = ["wait", "rest"];
    for (const a of g.actions) {
      a.weights = {};
      a.base = 1;
    }
  });
  const w = await Engine.open(data, 1, undefined, 3);
  w.advance(0);
  assert.equal(w.inspect("unit:1").pending.action, "wait");
  assert.equal(w.history().length, 3);
  assert.equal(w.history()[0].choices.length, 2);
});
test("empty world can skip years, cannot go backwards", async () => {
  const w = await Engine.open(
    variant((g) => {
      g.groups = [];
    }),
  );
  w.advance(876000);
  assert.equal(w.stats.events, 0);
  assert.throws(() => w.advance(1), /LIMIT/);
});
test("event storm leaves a resumable prefix", async () => {
  const a = await start(30),
    b = await start(30);
  assert.throws(() => a.advance(200, 10), /LIMIT/);
  assert.equal(a.stats.events, 10);
  const c = await Engine.open(raw, 0, a.save());
  c.advance(200);
  b.advance(200);
  assert.equal(await c.fingerprint(), await b.fingerprint());
});
test("observers have no write authority", async () => {
  const w = await start(30);
  w.advance(120);
  const s = w.save();
  w.snapshot().world.food = -1;
  w.stats.world.food = -1;
  w.inspect("you:1").values.coins = -1;
  w.history().length = 0;
  assert.equal(w.save(), s);
});
test("legacy exact-mode migration", async () => {
  const w = await start(30);
  w.advance(48);
  const old = w.snapshot();
  old.schema = 0;
  delete old.mode;
  assert.deepEqual(
    (await Engine.open(raw, 0, JSON.stringify(old))).snapshot(),
    w.snapshot(),
  );
});
for (const [title, change] of Object.entries({
  "duplicate ID": (g) => g.actions.push(g.actions[0]),
  "unknown reference": (g) => g.groups[0].actions.push("lost"),
  "missing edge": (g) => g.locations[0].edges.push("missing"),
  "host call": (g) =>
    (g.actions[0].when = [["energy", "eval", "process.exit()"]]),
  "file path": (g) => (g.manifest.id = "../outside"),
  "out of bounds": (g) => (g.groups[1].values.energy = 11),
  fraction: (g) => (g.groups[0].values.energy = 1.2),
  "zero duration": (g) => (g.actions[0].duration = 0),
  "oversized rule table": (g) => {
    g.rules = Array(17).fill(g.rules[0]);
  },
  "missing template symbol": (g) => (g.actions[0].text = "{missing}"),
  "negative debit": (g) => (g.actions[0].cost = { coins: -1 }),
  "reserved ID": (g) => (g.groups[0].id = "constructor"),
  "unsafe script field": (g) => (g.script = "alert(1)"),
  "population overflow": (g) => (g.groups[1].count = 10000),
}))
  test("package rejects " + title, () =>
    assert.throws(() => readPackage(variant(change)), /INVALID|LIMIT|SCHEMA/),
  );
test("invalid JSON, hostile keys, oversized and deep input", () => {
  for (const s of [
    "{",
    '{"__proto__":1}',
    " ".repeat(262145),
    "[".repeat(10000) + "]".repeat(10000),
  ])
    assert.throws(() => readPackage(s), /INVALID|LIMIT|JSON/);
});
for (const [title, change] of Object.entries({
  version: (s) => (s.schema = 22),
  engine: (s) => (s.engine = "next"),
  hash: (s) => (s.hash = "0".repeat(64)),
  "duplicate entity": (s) => (s.entities[1] = s.entities[0]),
  bounds: (s) => (s.entities[0].values.coins = -1),
  "lost wake": (s) => s.queue.pop(),
  "duplicate job": (s) => s.queue.push(s.queue[0]),
  "past job": (s) => (s.queue[0].at = 0),
  "invalid action": (s) => (s.queue[0].action = "escape"),
  "inadmissible priority": (s) => (s.queue[0].priority = 1),
  "unknown field": (s) => (s.deploy = true),
}))
  test("save rejects " + title, async () => {
    const w = await start(30);
    w.advance(200);
    const s = w.snapshot();
    change(s);
    await assert.rejects(
      Engine.open(raw, 42, JSON.stringify(s)),
      /INVALID|VERSION|SCHEMA/,
    );
  });
test("location membership survives repeated swap removals and checkpoint restore", async () => {
  let w = await start(100);
  for (let i = 0; i < 30; i++) {
    w.advance(w.time + 24);
    const all = w.snapshot().entities;
    for (const loc of ["home", "square", "market", "farm"]) {
      assert.deepEqual(
        w.at(loc),
        all
          .filter((e) => e.at === loc)
          .map((e) => e.id)
          .sort(),
      );
    }
    if (i === 10) w = await Engine.open(sample("petri-dish", 100), 0, w.save());
  }
});
test("matched seeds replicate, different offsets diverge", async () => {
  const a = await start(30, 96, 42),
    b = await start(30, 96, 42),
    c = await start(30, 96, 7);
  for (const x of [a, b, c]) x.advance(240);
  assert.equal(await a.fingerprint(), await b.fingerprint());
  assert.notDeepEqual(a.snapshot().queue, c.snapshot().queue);
});
test("causal chain includes a rule input to scored follow-up", async () => {
  const w = await start(30, 512);
  w.advance(192);
  const history = w.history();
  const a = history.find(
    (t) => t.actor === "unit:16" && t.time === 180 && t.kind === "complete",
  );
  assert.ok(
    a.changes.some(
      (c) =>
        c.by === "metabolism" &&
        c.key === "hunger" &&
        c.before === 3 &&
        c.after === 4,
    ),
  );
  const next = history.find((t) => t.parent === a.id);
  assert.equal(next.action, "goMarket");
  assert.equal(next.choices.find((c) => c.action === "goMarket").score, 39);
});
