import { start, sample } from "../packages/lab/load.mjs";
import { Engine } from "../packages/core/engine.ts";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import os from "node:os";
const suite = process.argv[2] || "fast",
  budget = Number(process.argv[3] || 600);
const now = () => performance.now(),
  begin = now(),
  seed = 42;
const meta = {
  suite,
  seed,
  budgetSeconds: budget,
  commit:
    process.env.GETS_COMMIT ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  node: process.version,
  os: [os.type(), os.release(), os.arch()],
  cpu: os.cpus()[0].model,
  visibleThreads: os.availableParallelism(),
  ram: os.totalmem(),
  gc: !!global.gc,
  build: "Node native TS, exact",
  warmupDays: 30,
};
const results = [];
function flush() {
  const s = JSON.stringify({ meta, results }, null, 2);
  if (process.env.BENCH_OUT) writeFileSync(process.env.BENCH_OUT, s + "\n");
}
function metrics(times, events) {
  const ms = times.reduce((x, y) => x + y, 0);
  times.sort((a, b) => a - b);
  const p = (q) => times[Math.ceil(times.length * q) - 1];
  return {
    days: times.length,
    events,
    ms,
    daysSec: (times.length * 1000) / ms,
    eventsSec: (events * 1000) / ms,
    p50: p(0.5),
    p95: p(0.95),
    p99: p(0.99),
  };
}
async function run(id, n, days, trace, targets = [days]) {
  const raw = sample("petri-dish", n);
  let w = await start(n, trace, seed);
  for (let i = 0; i < 30; i++) w.advance(w.time + 24);
  w = await start(n, trace, seed);
  const item = {
    id,
    n,
    days,
    trace,
    hash: w.hash,
    windows: [],
    daysDone: 0,
    complete: false,
  };
  results.push(item);
  const t0 = now();
  let day = 0;
  for (const end of targets) {
    const width = Math.min(150, end);
    while (day < end - width && now() - begin < budget * 1000) {
      w.advance(w.time + 24);
      day++;
    }
    const windows = [];
    while (day < end && now() - begin < budget * 1000) {
      const before = w.stats.events,
        times = [];
      for (let k = 0; k < 30 && day < end; k++) {
        const t = now();
        w.advance(w.time + 24);
        times.push(now() - t);
        day++;
      }
      windows.push(metrics(times, w.stats.events - before));
    }
    item.daysDone = day;
    const { world, counts, queue } = w.stats;
    assert.equal(queue, n - 1);
    assert.equal(
      world.food,
      30 +
        world.produced -
        counts.buy -
        w.snapshot().queue.filter((e) => e.action === "buy").length,
    );
    assert.equal(world.produced, counts.harvest * 2);
    global.gc?.();
    const { heapUsed, rss } = process.memoryUsage();
    const st = now(),
      save = w.save(),
      lt = now();
    const copy = await Engine.open(raw, seed, save, trace),
      done = now();
    const digest = await w.fingerprint();
    assert.equal(digest, await copy.fingerprint());
    const events = windows.reduce((s, x) => s + x.events, 0),
      ms = windows.reduce((s, x) => s + x.ms, 0);
    const row = {
      day,
      windows,
      events,
      ms,
      eventsSec: ms ? (events * 1000) / ms : null,
      heapUsed,
      rss,
      bytes: Buffer.byteLength(save),
      saveMs: lt - st,
      loadMs: done - lt,
      digest,
      ...w.stats,
    };
    item.windows.push(row);
    if (id === "B06") w = copy;
    item.elapsedMs = now() - t0;
    item.complete = day === days;
    console.error(id, day, row.eventsSec, heapUsed, row.bytes);
    flush();
    if (day < end) break;
  }
  if (id === "B03" && item.complete) {
    const rates = item.windows.map((r) => r.eventsSec);
    item.loss = 1 - rates.at(-1) / rates[0];
    item.ratePass = item.loss <= 0.2;
  }
  flush();
}
if (suite === "longitudinal")
  await run("B03", 1000, 36500, 0, [365, 3650, 18250, 36500]);
else if (suite === "fast") await run("B01", 30, 30, 96);
else if (suite === "matrix") {
  await run("B01", 30, 30, 96);
  await run("B02", 1000, 365, 0);
  await run("B04", 10000, 30, 0);
  for (const n of [30, 300, 1000])
    for (const cap of [0, 96]) await run("B05", n, 60, cap);
  await run("B06", 1000, 150, 96, [30, 60, 90, 120, 150]);
} else throw Error("Unknown suite");
console.log(JSON.stringify({ meta, results }));
if (results.some((r) => !r.complete || r.ratePass === false))
  process.exitCode = 1;
