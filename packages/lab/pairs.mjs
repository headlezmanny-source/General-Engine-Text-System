import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { Foundation } from "../core/foundation.ts";
export async function pairs() {
  const results = [];
  for (const [name, key, levels] of [
    ["hospital", "batch", [3, 1, 0]],
    ["settlement", "yield", [3, 1, 0]],
  ]) {
    const raw = readFileSync(
      new URL("../../games/foundation/" + name + ".json", import.meta.url),
      "utf8",
    );
    const rows = [],
      traces = [];
    for (let seed = 42; seed < 62; seed++) {
      const original = await Foundation.open(raw, seed);
      original.advance(24 * 5);
      const start = original.save(),
        before = await original.fingerprint();
      for (const level of levels) {
        const w = await Foundation.open(
          raw,
          seed,
          start,
          seed === 42 ? 384 : 0,
        );
        assert.equal(await w.fingerprint(), before);
        w.intervene(key, level);
        const trajectory = [];
        for (let d = 6; d <= 30; d++) {
          w.advance(24 * d);
          const { world, population, edges, failures, counts } = w.stats;
          if (name === "hospital") {
            assert.equal(population, 4 + world.admitted - world.served);
            assert.equal(edges, world.assigned - world.served);
            const held = w
              .list(3)
              .reduce(
                (n, id) => n + (w.inspect(id).bag["goods.kit"]?.n ?? 0),
                0,
              );
            assert.equal(
              held + world.served + world.stock,
              4 + 5 * 3 + (d - 5) * level,
            );
          } else {
            assert.equal(population, 8 + world.arrivals);
            const stock = w
              .list(2)
              .reduce(
                (n, id) => n + (w.inspect(id).bag["goods.grain"]?.n ?? 0),
                0,
              );
            assert.equal(
              stock + world.meals,
              original.stats.counts["port.shift"] * 3 +
                (counts["port.shift"] - original.stats.counts["port.shift"]) *
                  level,
            );
          }
          if (seed === 42 && [6, 12, 20, 30].includes(d))
            trajectory.push({ d, world, population, edges, failures });
          if (seed === 42 && d === 30) {
            const history = w.history();
            const wanted =
              name === "hospital"
                ? [
                    "ward.shipment",
                    "ward.assign",
                    "ward.fetch",
                    "ward.finish",
                    "ward.rest",
                  ]
                : ["port.shift", "port.buy", "port.visit", "port.pause"];
            const sample = [];
            for (const action of wanted) {
              const record = history.find(
                (t) => t.kind === "complete" && t.name === action,
              );
              if (!record) continue;
              const decision = history.find(
                (x) => x.kind === "start" && x.parent === record.id,
              );
              sample.push({ record, decision });
            }
            traces.push({
              level,
              trajectory,
              sample,
              conflict: history.find((x) => x.kind === "rollback"),
            });
          }
        }
        const { population, edges, failures, world, counts } = w.stats;
        rows.push({
          seed,
          before,
          level,
          hash: await w.fingerprint(),
          population,
          edges,
          failures,
          ...world,
          ...counts,
        });
      }
    }
    const summary = levels.map((level) => {
      const group = rows.filter((r) => r.level === level);
      const stats = { level };
      for (const k of Object.keys(group[0]).filter(
        (k) =>
          typeof group[0][k] === "number" && !["seed", "level"].includes(k),
      )) {
        const xs = group.map((r) => r[k]);
        stats[k] = {
          min: Math.min(...xs),
          mean: xs.reduce((a, b) => a + b, 0) / xs.length,
          max: Math.max(...xs),
        };
      }
      return stats;
    });
    results.push({
      name,
      key,
      hash: (await Foundation.open(raw)).hash,
      summary,
      traces,
      rows,
    });
  }
  return { startDay: 5, endDay: 30, results };
}
