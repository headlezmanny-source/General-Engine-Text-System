import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { Foundation } from "../packages/core/foundation.ts";
import { migrateSave, openWorld } from "../packages/core/runtime.ts";
import { sample } from "../packages/lab/load.mjs";
const m = () => ({
  id: "m",
  version: "1",
  world: { x: 0 },
  places: [{ id: "p", fields: { x: 1 } }],
  items: [{ id: "unit" }, { id: "key", unique: true, slot: "one" }],
  components: [{ id: "base", fields: { n: 1 } }],
  relations: [{ id: "tie", fields: { v: 0 }, directed: false, limit: 1 }],
  kinds: [
    {
      id: "a",
      initial: 2,
      using: ["m.base"],
      control: "manual",
      actions: ["m.do"],
      place: "m.p",
      capacity: 5,
      stock: { "m.unit": 2, "m.key": 1 },
      slots: ["one"],
    },
    { id: "b", initial: 2, place: "m.p", fields: { n: 0 }, capacity: 3 },
  ],
  events: [{ id: "inc", effects: [["add", "world.x", 1]] }],
  actions: [
    { id: "do", duration: 2, target: "m.b", effects: [["add", "target.n", 1]] },
  ],
});
const make = (f) => {
  const mod = m();
  f?.(mod, mod.actions[0]);
  return JSON.stringify({ id: "fixture", schema: 2, modules: [mod] });
};
const open = (f, trace = 20) => Foundation.open(make(f), 42, undefined, trace);
test("v1 pending actions migrate without resampling or double charging", async () => {
  const raw = sample(),
    s = readFileSync("tests/fixtures/genesis.save.txt", "utf8");
  const copy = await openWorld(raw, 9, await migrateSave(raw, s));
  copy.advance(720);
  assert.equal(
    await copy.fingerprint(),
    "08e25af69b8d39687bc58240467165524beaed16b0bc69c1a871187eb13364c9",
  );
  await assert.rejects(migrateSave(make(), s), /VERSION/);
});
test("multi-scope writes link, grant and transfer on one completion", async () => {
  const w = await open(
    (g, a) =>
      (a.effects = [
        ["let", "d", ["+", "location.x", "actor.n"]],
        ["add", "world.x", "local.d"],
        ["set", "target.n", "local.d"],
        ["link", "m.tie"],
        ["adjust", "m.tie", "v", 4],
        ["transfer", "actor", "target", "m.unit", 1],
        ["add", "location.x", 1],
      ]),
  );
  w.intent(1, "m.do", 3);
  w.advance(2);
  assert.equal(w.inspect(3).values.n, 2);
  assert.equal(w.stats.world.x, 2);
  assert.equal(w.neighbors(3)[0].values.v, 4);
  assert.equal(w.inspect(3).bag["m.unit"].n, 1);
  w.intent(1, "m.do", 4);
  w.advance(4);
  assert.equal(w.stats.failures, 1);
  assert.equal(w.stats.world.x, 2);
});
test("late failure rolls back two bags, both entity fields, serial counter, graph, location and staged jobs", async () => {
  const w = await open(
    (g, a) =>
      (a.effects = [
        ["transfer", "actor", "target", "m.key", 1],
        ["give", "actor", "m.key", 1],
        ["add", "actor.n", 2],
        ["add", "target.n", 1],
        ["link", "m.tie"],
        ["adjust", "m.tie", "v", 2],
        ["emit", "m.inc", 1],
        ["add", "location.x", 2],
        ["add", "world.x", 3],
        ["give", "target", "m.unit", 4],
      ]),
  );
  const before = w.snapshot();
  w.intent(1, "m.do", 3);
  w.advance(2);
  for (const k of ["itemSeq", "world", "locations", "edges", "queue"])
    assert.deepEqual(w.snapshot()[k], before[k]);
  for (const e of before.entities) {
    assert.deepEqual(w.inspect(e.id).bag, e.bag);
    assert.deepEqual(w.inspect(e.id).values, e.values);
  }
  assert.equal(w.history().at(-1).kind, "rollback");
});
test("completion revalidation resolves a race by stable sequence", async () => {
  const w = await open((g, a) => (a.when = ["==", "target.n", 0]));
  w.intent(2, "m.do", 3);
  w.intent(1, "m.do", 3);
  w.advance(2);
  assert.equal(w.inspect(2).last, "m.do");
  assert.equal(w.inspect(1).failed, "m.do");
  assert.equal(w.inspect(3).values.n, 1);
});
test("deletion cancels owned and inbound work, clears graph and issues fresh IDs", async () => {
  const data = make((g, a) => {
    a.effects = [["link", "m.tie"]];
    g.events.push(
      {
        id: "erase",
        effects: [
          ["remove", "actor"],
          ["spawn", "m.b"],
        ],
      },
      {
        id: "created",
        on: "create",
        filter: "m.b",
        effects: [["add", "actor.n", 1]],
      },
      {
        id: "removed",
        on: "delete",
        filter: "m.b",
        effects: [["add", "world.x", 1]],
      },
    );
  });
  const w = await Foundation.open(data);
  w.intent(1, "m.do", 3);
  w.advance(2);
  w.intent(2, "m.do", 3);
  w.schedule("m.inc", 8, 3);
  w.schedule("m.erase", 1, 3);
  const b = await Foundation.open(data, 99, w.save());
  for (const x of [w, b]) {
    x.advance(20);
    assert.throws(() => x.inspect(3), /REFERENCE/);
    assert.equal(x.inspect(5).values.n, 1);
    assert.equal(x.stats.world.x, 1);
    assert.deepEqual(x.neighbors(1), []);
    assert.equal(x.stats.queue, 0);
    assert.deepEqual(x.query("m.b", "m.p"), [4, 5]);
    assert.equal(x.inspect(2).failed, "m.do");
  }
  assert.equal(w.save(), b.save());
});
test("refuse deletion of a nonempty bag; unique objects remain equipped through save", async () => {
  const data = make((g, a) => {
    a.effects = [["equip", "actor", "m.key"]];
    g.events.push({ id: "erase", effects: [["remove", "actor"]] });
  });
  const w = await Foundation.open(data);
  w.intent(1, "m.do", 3);
  w.advance(2);
  w.schedule("m.erase", 1, 1);
  w.advance(3);
  const b = await Foundation.open(data, 42, w.save());
  assert.equal(b.inspect(1).bag["m.key"].worn, true);
  assert.equal(b.stats.failures, 1);
});
test("scheduled jobs precede completions; recurring and owned events cancel", async () => {
  const w = await open((g, a) => {
    g.events[0].start = 2;
    g.events[0].every = 1;
    a.when = ["==", "world.x", 0];
  });
  w.intent(1, "m.do", 3);
  w.advance(2);
  assert.equal(w.stats.failures, 1);
  assert.equal(w.cancel(w.snapshot().queue.find((j) => j.repeat).id), true);
  const id = w.schedule("m.inc", 2, 4);
  assert.equal(w.cancel(id), true);
  assert.equal(w.cancel(id), false);
  w.advance(30);
  assert.equal(w.stats.world.x, 1);
});
test("bounded depth, queue, rollback and advance continuation", async () => {
  const data = make((g) => {
    g.events[0].start = 1;
    g.events[0].effects.push(["emit", "m.inc", 1]);
  });
  const w = await Foundation.open(data);
  assert.throws(() => w.advance(30, 3), /LIMIT/);
  const b = await Foundation.open(data, 0, w.save());
  b.advance(30);
  assert.equal(b.stats.world.x, 8);
  assert.equal(b.stats.failures, 1);
  assert.equal(b.stats.queue, 0);
  const small = await Foundation.open(
    make().replace('"schema":2', '"schema":2,"profile":"small"'),
  );
  for (let i = 0; i < 1024; i++) small.schedule("m.inc", 1);
  assert.throws(() => small.schedule("m.inc", 1), /LIMIT/);
});
test("goal, priority and deterministic tie break influence utility", async () => {
  const w = await open((g) => {
    g.kinds[0].control = "utility";
    g.kinds[0].actions.push("m.other");
    g.actions.push({ id: "other", duration: 2, effects: [], score: -1 });
  });
  w.goal(1, "m.other", 50, 4);
  w.advance(12);
  assert.equal(w.inspect(1).pending.name, "m.other");
  assert.equal(w.inspect(2).pending.target, 3);
});
test("property: generated transfers conserve items across arbitrarily timed checkpoints", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.boolean(), { minLength: 4, maxLength: 22 }),
      async (cmds) => {
        const data = make((g, a) => {
          a.effects = [["transfer", "actor", "target", "m.unit", 1]];
          g.actions.push({
            id: "back",
            target: "m.b",
            duration: 2,
            effects: [["transfer", "target", "actor", "m.unit", 1]],
          });
          g.kinds[0].actions.push("m.back");
        });
        let w = await Foundation.open(data);
        for (const forward of cmds) {
          const key = forward ? "m.do" : "m.back";
          if (w.options(1).some((x) => x.action === key)) w.intent(1, key, 3);
          w.advance(w.time + 1);
          const s = w.save();
          w = await Foundation.open(data, 4, s);
          assert.equal(w.save(), s);
          const n = (id) => w.inspect(id).bag["m.unit"]?.n ?? 0;
          assert.equal(n(1) + n(3), 2);
          w.advance(w.time + 2);
        }
      },
    ),
    { numRuns: 32, seed: 434 },
  );
});
test("property: malformed references and expressions fail closed", async () => {
  await fc.assert(
    fc.asyncProperty(fc.nat(99999), async (n) => {
      await assert.rejects(
        open((g, a) => (a.effects = [["emit", "m.unknown" + n, 1]])),
        /m.actions.do/,
      );
    }),
    { seed: 28, numRuns: 40 },
  );
  for (const expr of [
    ["eval", 1, 2],
    ["qty", "actor", "bad.x"],
    "actor.missing",
    ["+", 1],
    Array.from({ length: 10 }).reduce((x) => ["not", x], 0),
  ])
    await assert.rejects(open((g, a) => (a.when = expr)));
  for (const code of [
    [["emit", "m.inc", 0]],
    [
      ["set", "world.x", ["+", 1, 2]],
      ["spawn", "m.no"],
    ],
    Array(33).fill(["remove", "actor"]),
  ])
    await assert.rejects(open((g, a) => (a.effects = code)));
  const w = await open(
    (g, a) =>
      (a.effects = [
        ["add", "world.x", 1],
        ["set", "target.n", ["*", 1000000, 1000000]],
      ]),
  );
  w.intent(1, "m.do", 3);
  w.advance(2);
  assert.equal(w.stats.world.x, 0);
});
test("malformed checkpoints cannot alter active state", async () => {
  const w = await open();
  w.intent(1, "m.do", 3);
  const s = w.save();
  for (const mutate of [
    (x) => (x.queue[0].target = 99),
    (x) => (x.queue[0].owner = 0),
    (x) => (x.entities[0].values.n = 0.5),
    (x) => (x.entities[1].bag["m.key"].serial = 1),
    (x) => x.edges.push({ a: 1, b: 33, type: "m.tie", values: { v: 0 } }),
    (x) => x.queue.push(x.queue[0]),
    (x) => (x.modules.m = "2"),
    (x) => (x.entities[1].bag["m.unit"].n = -2),
    (x) => (x.entities[1].bag["m.unit"].owner = 1),
    (x) => (x.hash = "0".repeat(64)),
  ]) {
    const x = JSON.parse(s);
    mutate(x);
    await assert.rejects(Foundation.open(make(), 0, JSON.stringify(x)));
    assert.equal(w.save(), s);
  }
});
