// Verify the checked-in evidence independently of the measurement loop.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { start } from "../packages/lab/load.mjs";
const read = (name) =>
  JSON.parse(
    readFileSync(new URL("../reports/" + name + ".json", import.meta.url)),
  );
const before = read("initial-long").results[0],
  after = read("long").results[0];
const matrix = read("matrix").results;
const frames = after.windows;
assert.equal(after.complete, true);
assert.equal(after.hash, (await start(1000)).hash);
assert.deepEqual(
  frames.map((f) => f.day),
  [365, 3650, 18250, 36500],
);
for (const [i, f] of frames.entries()) {
  assert.equal(f.digest, before.windows[i].digest);
  assert.deepEqual(f.counts, before.windows[i].counts);
  assert.equal(f.events, before.windows[i].events);
  assert.equal(f.queue, 999);
  assert.equal(f.trace, 0);
  assert.equal(f.windows.length, 5);
  const total = (k) => f.windows.reduce((s, w) => s + w[k], 0);
  assert.equal(total("days"), 150);
  assert.equal((total("events") * 1000) / total("ms"), f.eventsSec);
}
assert.equal(
  frames[0].digest,
  matrix.find((x) => x.id === "B02").windows[0].digest,
);
assert.equal(before.ratePass, false);
assert.ok(1 - frames.at(-1).eventsSec / frames[0].eventsSec <= 0.2);
for (const n of [30, 300, 1000]) {
  const [a, b] = matrix
    .filter((x) => x.id === "B05" && x.n === n)
    .map((x) => x.windows[0]);
  assert.equal(a.digest, b.digest);
  assert.equal(a.bytes, b.bytes);
  assert.equal(a.trace, 0);
  assert.equal(b.trace, 96);
}
const chain = matrix.find((x) => x.id === "B06").windows;
const continuous = await start(1000, 0);
for (const f of chain) {
  while (continuous.time < 24 * f.day) continuous.advance(continuous.time + 24);
  assert.equal(await continuous.fingerprint(), f.digest);
}
const exp = read("experiment");
assert.equal(exp.rows.length, 40);
for (let i = 0; i < 40; i += 2) {
  const [a, b] = exp.rows.slice(i, i + 2);
  assert.equal(a.seed, b.seed);
  assert.equal(a.checkpoint, b.checkpoint);
  assert.ok(a.meals > b.meals && a.wait < b.wait);
}
const ui = read("browser");
assert.equal(ui.checks.length, 20);
assert.deepEqual(ui.errors, []);
for (let i = 0; i < 10; i++)
  assert.equal(ui.checks[i].hash, ui.checks[i + 10].hash);
console.log(
  "Four century checkpoints, three trace pairs, five resumed sessions, twenty interventions and browser pairs agree.",
);
