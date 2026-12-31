import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { pairs } from "../packages/lab/pairs.mjs";
const raw = (name) =>
  readFileSync(
    new URL("../reports/foundation/" + name, import.meta.url),
    "utf8",
  );
const read = (name) => JSON.parse(raw(name + ".json"));
const days = [365, 3650, 18250, 36500];
const reference = read("genesis").results[0];
for (const name of ["genesis", "genesis2", "compat", "compat2"]) {
  const x = read(name).results[0];
  assert.ok(x.complete);
  assert.equal(x.hash, reference.hash);
  assert.equal(x.windows.at(-1).events, 83465060);
  assert.deepEqual(
    x.windows.map((y) => y.day),
    days,
  );
  const samples = raw(name + ".jsonl")
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  assert.equal(samples.length, 4);
  for (const [i, row] of x.windows.entries()) {
    const prior = reference.windows[i];
    for (const key of ["digest", "bytes", "events", "counts", "world", "queue"])
      assert.deepEqual(row[key], prior[key]);
    assert.ok(samples[i].after.heapUsed > 0);
    const sum = (key) => row.windows.reduce((s, w) => s + w[key], 0);
    assert.equal(sum("days"), 150);
    assert.equal((sum("events") * 1000) / sum("ms"), row.eventsSec);
  }
  if (name.startsWith("compat")) {
    const base = read(name.replace("compat", "genesis")).results[0];
    assert.ok(x.ratePass);
    assert.ok(base.elapsedMs / x.elapsedMs >= 0.8);
  }
}
const first = read("century").rows;
for (const name of ["century", "repeat"]) {
  const { rows } = read(name);
  assert.deepEqual(
    rows.map((r) => r.day),
    days,
  );
  assert.ok(rows.at(-1).rate >= 0.8 * rows[0].rate);
  assert.equal(rows.at(-1).events, 11595150);
  for (const [i, r] of rows.entries()) {
    assert.equal(r.hash, first[i].hash);
    assert.equal(r.queue, 951);
    assert.equal(r.edges, 950);
    assert.equal(r.failures, 0);
    assert.equal(r.inventory, 0);
    assert.equal(r.world.cycles, r.day);
    assert.equal(r.metrics.queries, r.events - r.day);
  }
}
const fixed = read("edges").rows;
assert.equal(fixed.length, 9);
for (const n of [0, 1000, 10000]) {
  const sample = fixed.filter((r) => r.edges === n);
  assert.equal(sample.length, 3);
  for (const row of sample) {
    assert.equal(row.vertices, 10000);
    assert.equal(row.hash, sample[0].hash);
    assert.equal(row.queryMs.length, 10);
  }
}
const stress = read("stress").rows;
const group = (prefix, count) => {
  const rows = stress.filter((r) => r.label.startsWith(prefix));
  assert.equal(rows.length, count);
  return rows;
};
for (const r of group("sparse", 9)) assert.equal(r.population, 2 * r.edges);
for (const r of group("inventory", 3))
  assert.ok(r.inventory === 1 && r.failures === 0 && r.events === 100001);
for (const r of group("churn", 3))
  assert.ok(r.removed === 100000 && r.queue === 100 && r.population === 100);
for (const r of group("storm", 3))
  assert.ok(r.failures === 47625 && r.queue === 0);
for (const r of group("modules", 9)) assert.equal(r.samples, 20);
const end = group("resume", 20).at(-1);
assert.equal(end.hash, group("control", 1)[0].hash);
const large = group("10k", 3);
for (const r of large)
  assert.ok(
    r.hash === large[0].hash &&
      r.population === 10000 &&
      r.edges === 9500 &&
      r.failures === 0,
  );
for (const name of ["browser-v1", "browser-v2"]) {
  const b = read(name);
  assert.ok(b.offline);
  assert.deepEqual(b.errors, []);
  assert.equal(b.checks.length, 20);
  for (let i = 0; i < 10; i++)
    assert.equal(b.checks[i].hash, b.checks[i + 10].hash);
}
assert.equal(JSON.stringify(await pairs()), raw("pairs.json").trim());
console.log(
  "Verified four comparable B03 runs, two expanded centuries, stress matrix, browser checkpoints and fresh paired experiments.",
);
