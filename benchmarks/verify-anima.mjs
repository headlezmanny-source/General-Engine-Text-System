import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const read = (k) =>
  JSON.parse(readFileSync("reports/anima/" + k + ".json", "utf8"));
const ratio = (before, after) =>
  assert(before / after >= 0.8, "comparable throughput fell more than 20%");
const [a, b] = ["genesis", "compat3"].map((x) => read(x).results[0]);
for (const r of [a, b]) {
  assert(r.complete && r.ratePass);
  assert.equal(r.daysDone, 36500);
  assert.equal(r.windows.length, 4);
}
const project = (rows) =>
  rows.map(({ day, events, bytes, hash, digest, counts }) => ({
    day,
    events,
    bytes,
    hash,
    digest,
    counts,
  }));
assert.deepEqual(project(a.windows), project(b.windows));
ratio(a.elapsedMs, b.elapsedMs);
const c = read("foundation"),
  d = read("v23");
assert.equal(d.rows.length, 4);
assert.deepEqual(project(c.rows), project(d.rows));
ratio(c.totalMs, d.totalMs);
for (const r of [c, d]) assert(r.loss <= 0.2);
const years = read("century").rows;
assert.equal(years.at(-1).year, 100);
for (const y of years) {
  assert.equal(y.stats.population, 1000);
  assert.equal(y.stats.failures, 0);
}
const pairs = read("pairs");
assert.equal(pairs.rows.length, 100);
const replay = JSON.parse(
  execFileSync(process.execPath, ["benchmarks/anima.mjs", "pairs"], {
    encoding: "utf8",
  }),
);
assert.deepEqual(replay.rows, pairs.rows);
assert.deepEqual(replay.trace, pairs.trace);
for (const [i, n] of [
  [1, 20],
  [2, 20],
  [3, 16],
]) {
  const browser = read("browser-v" + i);
  assert.equal(browser.checks.length, n);
  assert.deepEqual(browser.errors, []);
}
assert.equal(read("academy").core, read("century").core);
for (const row of read("targets").rounds)
  assert.equal(row.actualCoverage, 1024);
console.log("ANIMA archived gates agree and 100 paired worlds replayed");
