import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { sample } from "../packages/lab/load.mjs";
import { Engine } from "../packages/core/engine.ts";
import { readPackage } from "../packages/core/schema.ts";
import { Queue, compare } from "../packages/core/queue.ts";
const settings = { seed: 314159, numRuns: 100, verbose: true };
test("generated heaps match sorted model", () => {
  fc.assert(
    fc.property(
      fc.array(fc.tuple(fc.nat(50), fc.nat(1)), { maxLength: 200 }),
      (rows) => {
        const q = new Queue();
        const jobs = rows.map(([at, priority], seq) => ({ at, priority, seq }));
        for (const j of jobs) q.push(j);
        for (const j of jobs.sort(compare)) assert.deepEqual(q.pop(), j);
      },
    ),
    settings,
  );
});
test("generated invalid references and bounds", () => {
  fc.assert(
    fc.property(fc.integer({ min: 11, max: 1e6 }), fc.nat(1000), (n, i) => {
      const g = JSON.parse(sample());
      if (i % 2) g.actions[0].to = "bad" + n;
      else g.groups[1].values.energy = n;
      assert.throws(() => readPackage(JSON.stringify(g)));
    }),
    settings,
  );
});
test("generated packages, intent streams, stock conservation and replay", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.nat(1e6),
      fc.integer({ min: 2, max: 50 }),
      fc.array(fc.nat(100), { minLength: 4, maxLength: 16 }),
      async (seed, population, commands) => {
        const g = JSON.parse(sample("petri-dish", population));
        g.world.yield = seed % 5;
        g.spread = 1 + (seed % 24);
        const raw = JSON.stringify(g),
          a = await Engine.open(raw, seed, undefined, 4);
        let b = await Engine.open(raw, seed, undefined, 0);
        for (const [i, cmd] of commands.entries()) {
          const opt = a.options("you:1").filter((x) => !x.reason);
          for (const w of [a, b]) {
            if (opt.length) w.intent("you:1", opt[cmd % opt.length].action);
            w.advance(w.time + cmd);
          }
          if (i === 2) b = await Engine.open(raw, 0, b.save());
          const { world, counts } = a.stats;
          assert.ok(world.food >= 0);
          assert.equal(world.produced, g.world.yield * counts.harvest);
          assert.equal(
            world.food,
            30 +
              world.produced -
              counts.buy -
              a.snapshot().queue.filter((e) => e.action === "buy").length,
          );
          assert.ok(a.history().length <= 4);
        }
        assert.equal(await a.fingerprint(), await b.fingerprint());
      },
    ),
    settings,
  );
});
