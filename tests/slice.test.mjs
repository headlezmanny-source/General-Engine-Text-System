import { test } from "node:test";
import assert from "node:assert/strict";
import { start, sample } from "../packages/lab/load.mjs";
import { Engine } from "../packages/core/engine.ts";
for (const game of ["petri-dish", "relay"]) {
  test(game + " checkpoint across pending work", async () => {
    const raw = sample(game),
      world = await Engine.open(raw);
    world.advance(25);
    const other = await Engine.open(raw, 0, world.save(), 0);
    for (const tick of [25, 240, 2400]) {
      world.advance(tick);
      other.advance(tick);
      assert.equal(await world.fingerprint(), await other.fingerprint());
    }
    assert.ok(world.history().some((e) => e.text));
  });
}
test("shared ledger", async () => {
  const w = await start(30);
  w.advance(720);
  const { counts, world } = w.stats;
  assert.equal(
    world.food,
    30 +
      world.produced -
      counts.buy -
      w.snapshot().queue.filter((e) => e.action === "buy").length,
  );
  assert.equal(counts.harvest * 2, world.produced);
});
