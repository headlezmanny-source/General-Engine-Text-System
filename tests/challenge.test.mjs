import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { Foundation } from "../packages/core/foundation.ts";
const fixture = (id) =>
  JSON.parse(readFileSync("games/foundation/" + id + ".json", "utf8"));
const observatory = fixture("signal");
observatory.modules.push(fixture("array"));
for (const game of [
  fixture("settlement"),
  fixture("hospital"),
  fixture("expedition"),
  observatory,
]) {
  test(
    game.id +
      " uninterrupted vs partitioned, shuffled modules and trace settings",
    async () => {
      const raw = JSON.stringify(game);
      const permuted = JSON.stringify({
        ...game,
        modules: game.modules.slice().reverse(),
      });
      const w = await Foundation.open(raw, 42, undefined, 0);
      let other = await Foundation.open(permuted, 42, undefined, 64);
      w.advance(240);
      for (const tick of [0, 1, 2, 6, 13, 24, 60, 117, 176, 240]) {
        other.advance(tick);
        const save = other.save();
        other = await Foundation.open(raw, 47, save, 64);
        assert.equal(other.save(), save);
      }
      assert.equal(w.save(), other.save());
      if (game.id === "signal") {
        assert.equal(w.stats.world.archived, 20);
        assert.equal(w.stats.world.windows, 10);
        assert.equal(
          await w.fingerprint(),
          "edf6cc68b5ece553b37eee4972981a3ea6813981a116185a7c396367115d05ca",
        );
      }
    },
  );
}
test("standalone signal and receiver have distinct identities and compatible clocks", async () => {
  const raw = JSON.stringify(fixture("signal"));
  const base = await Foundation.open(raw),
    combined = await Foundation.open(JSON.stringify(observatory));
  base.advance(240);
  combined.advance(240);
  assert.equal(base.stats.world.windows, combined.stats.world.windows);
  assert.equal(base.stats.population, 0);
  await assert.rejects(Foundation.open(raw, 42, combined.save()), /VERSION/);
  const missing = structuredClone(observatory);
  delete missing.modules[1].needs;
  await assert.rejects(Foundation.open(JSON.stringify(missing)));
});
test("manual expedition exercises the same priority-gated workflow as autonomous peers", async () => {
  const w = await Foundation.open(JSON.stringify(fixture("expedition")));
  assert.throws(() => w.intent(1, "trek.scan"), /INTENT/);
  const serial = w.inspect(1).bag["trek.meter"].serial;
  for (const action of ["fit", "hike", "scan", "scan", "return", "refill"]) {
    const key = "trek." + action;
    const chosen = w.options(1).find((x) => x.action === key);
    w.intent(1, key);
    assert.throws(() => w.intent(1, key), /INTENT/);
    w.advance(w.time + chosen.duration);
  }
  assert.equal(w.inspect(1).place, "trek.base");
  assert.equal(w.inspect(1).bag["trek.cell"].n, 4);
  assert.equal(w.inspect(1).bag["trek.meter"].serial, serial);
  assert.ok(w.stats.world.surveys > 1);
});
test("bounded selector prefix is explicit, specific manual IDs remain addressable", async () => {
  const data = structuredClone(observatory);
  data.profile = "small";
  const [dish, scanner] = data.modules[1].kinds;
  dish.initial = 18;
  scanner.control = "manual";
  const w = await Foundation.open(JSON.stringify(data));
  w.advance(1);
  assert.equal(w.options(19).length, 16);
  w.intent(19, "array.capture", 18);
  w.advance(4);
  assert.equal(w.inspect(18).values.seen, 1);
  assert.equal(w.stats.world.archived, 1);
});
test("v2 author and save byte caps, nested JSON and invalid operator amplification", async () => {
  const raw = JSON.stringify(observatory);
  await assert.rejects(Foundation.open(raw + " ".repeat(1048576)), /LIMIT/);
  await assert.rejects(Foundation.open(raw, 1, " ".repeat(67108865)), /LIMIT/);
  await assert.rejects(
    Foundation.open("[".repeat(24) + "1" + "]".repeat(24)),
    /LIMIT/,
  );
  const bomb = structuredClone(observatory);
  bomb.modules[1].actions[0].effects = Array.from({ length: 32 }, () => [
    "assert",
    ["and", ["==", 1, 1], ["==", 2, 2]],
  ]);
  await assert.rejects(Foundation.open(JSON.stringify(bomb)));
});
