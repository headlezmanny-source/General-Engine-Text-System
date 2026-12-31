// Counterfactual on a single shared package. Only the ranking flag differs after day 5.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { Foundation } from "../packages/core/foundation.ts";
const fixture = JSON.parse(
  readFileSync("games/foundation/settlement.json", "utf8"),
);
const port = fixture.modules.find((m) => m.id === "port");
port.world.rank = 0;
const buy = port.actions.find((a) => a.id === "buy");
const score = [
  "+",
  buy.score,
  ["*", "world.rank", ["qty", "target", "goods.grain"]],
];
buy.score = score;
const raw = JSON.stringify(fixture),
  rows = [],
  sample = [];
const base = JSON.parse(
  readFileSync("reports/foundation/pairs.json", "utf8"),
).results.find((r) => r.name === "settlement");
for (let seed = 42; seed < 62; seed++) {
  const original = await Foundation.open(raw, seed);
  original.advance(120);
  original.intervene("yield", 1);
  const before = await original.fingerprint();
  for (const rank of [0, 1]) {
    const w = await Foundation.open(
      raw,
      seed,
      original.save(),
      seed === 42 ? 128 : 0,
    );
    assert.equal(before, await w.fingerprint());
    w.intervene("rank", rank);
    const stock = () =>
      [1, 2].map((id) => w.inspect(id).bag["goods.grain"]?.n ?? 0);
    w.advance(623);
    if (seed === 42)
      sample.push({
        rank,
        time: w.time,
        stock: stock(),
        history: w
          .history()
          .filter((t) => t.name === "port.buy" && t.time >= 619),
      });
    w.advance(720);
    const { world, counts, failures } = w.stats;
    const previous = original.stats.counts["port.shift"];
    assert.equal(
      world.meals + stock().reduce((a, b) => a + b, 0),
      2 * previous + counts["port.shift"],
    );
    if (!rank) {
      const ref = base.rows.find((r) => r.seed === seed && r.level === 1);
      for (const [k, v] of Object.entries({
        ...counts,
        failures,
        meals: world.meals,
      }))
        assert.equal(ref[k], v);
    }
    rows.push({
      seed,
      before,
      rank,
      failures,
      meals: world.meals,
      visits: world.visits,
      shifts: counts["port.shift"],
      stock: stock(),
      hash: await w.fingerprint(),
    });
  }
}
const summary = [0, 1].map((rank) => ({
  rank,
  ...Object.fromEntries(
    ["failures", "meals", "visits", "shifts"].map((key) => [
      key,
      rows.filter((r) => r.rank === rank).reduce((n, x) => n + x[key], 0) / 20,
    ]),
  ),
}));
console.log(
  JSON.stringify(
    {
      content: (await Foundation.open(raw)).hash,
      score,
      summary,
      sample,
      rows,
    },
    null,
    2,
  ),
);
