import { strict as assert } from "node:assert";
import { start } from "./load.mjs";
function audit(w) {
  const { world, counts } = w.stats,
    q = w.snapshot().queue;
  const pending = q.filter((e) => e.action === "buy").length;
  assert.equal(world.food, 30 + world.produced - counts.buy - pending);
  assert.equal(world.meals, counts.buy);
  assert.equal(world.chats, counts.talk);
  assert.ok(world.food >= 0);
  const wealth = w
    .snapshot()
    .entities.reduce((sum, row) => sum + row.values.coins, 0);
  assert.equal(
    wealth,
    30 * 3 + 3 * counts.harvest - 2 * (counts.buy + pending),
  );
}
function distribution(rows) {
  const out = {};
  for (const field of [
    "meals",
    "rest",
    "talk",
    "wait",
    "food",
    "harvest",
    "meanHunger",
  ]) {
    const a = rows.map((x) => x[field]).sort((x, y) => x - y);
    out[field] = {
      min: a[0],
      median: (a[9] + a[10]) / 2,
      mean: a.reduce((x, y) => x + y) / a.length,
      max: a.at(-1),
    };
  }
  return out;
}
export async function experiment() {
  const rows = [],
    evidence = {};
  for (let seed = 42; seed < 62; seed++) {
    let initial = "";
    for (const rate of [2, 0]) {
      const w = await start(30, seed === 42 ? 256 : 0, seed);
      w.advance(7 * 24);
      audit(w);
      const checkpoint = await w.fingerprint();
      if (initial) assert.equal(initial, checkpoint);
      initial = checkpoint;
      w.intervene("yield", rate);
      const trajectory = [];
      for (let d = 8; d <= 90; d++) {
        w.advance(24 * d);
        audit(w);
        if (seed === 42) {
          if ([8, 10, 14, 30, 60, 90].includes(d)) trajectory.push(w.stats);
          // A completed rule changes an actual input into the next decision.
          if (!evidence[rate]) {
            const log = w.history();
            for (let i = 1; i < log.length; i++) {
              const a = log[i - 1],
                b = log[i];
              if (
                a.kind !== "complete" ||
                b.kind !== "start" ||
                b.parent !== a.id ||
                b.actor !== a.actor
              )
                continue;
              const market = b.choices.find((c) => c.action === "goMarket");
              const change = a.changes.find((c) =>
                rate
                  ? c.by === "metabolism" &&
                    c.key === "hunger" &&
                    c.before === 3 &&
                    c.after === 4
                  : c.by === "fatigue" && c.key === "energy",
              );
              if (
                change &&
                (rate
                  ? b.action === "goMarket"
                  : market.reason === "requires food" && b.action === "goHome")
              ) {
                evidence[rate] = {
                  day: d,
                  stockAtDayEnd: w.stats.world.food,
                  completion: a,
                  next: b,
                };
                break;
              }
            }
          }
        }
      }
      const { counts, world, events } = w.stats;
      const meanHunger =
        w
          .snapshot()
          .entities.slice(1)
          .reduce((x, e) => x + e.values.hunger, 0) / 29;
      rows.push({
        seed,
        rate,
        checkpoint,
        digest: await w.fingerprint(),
        events,
        meals: world.meals,
        food: world.food,
        rest: counts.rest,
        wait: counts.wait,
        talk: counts.talk,
        harvest: counts.harvest,
        meanHunger,
        ...(seed === 42 ? { trajectory } : {}),
      });
    }
  }
  assert.ok(evidence[0] && evidence[2], "missing causal examples");
  return {
    node: process.version,
    hash: (await start(30)).hash,
    days: 90,
    changeAfterDay: 7,
    population: 30,
    baseline: distribution(rows.filter((r) => r.rate)),
    intervention: distribution(rows.filter((r) => !r.rate)),
    evidence,
    rows,
  };
}
