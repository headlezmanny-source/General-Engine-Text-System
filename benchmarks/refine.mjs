import { Foundation } from "../packages/core/foundation.ts";
import { next } from "../packages/core/queue.ts";
import { getHeapStatistics } from "node:v8";
import { strict as assert } from "node:assert";
import { setImmediate as pause } from "node:timers/promises";
import os from "node:os";
const now = () => performance.now(),
  N = 1024,
  K = 64,
  D = 4096;
function policy(mode) {
  let seed = 42,
    sum = 0,
    misses = 0,
    hits = 0,
    reads = 0;
  const seen = new Set(),
    winners = new Set(),
    allowed = [];
  const start = now();
  for (let i = 0; i < N; i++) if (i % 7 === 0 || i === N - 1) allowed.push(i);
  for (let t = 0; t < D; t++) {
    let best = -1;
    const add = (i) => {
      seen.add(i);
      reads++;
      if (i % 7 === 0 || i === N - 1) best = Math.max(best, i);
    };
    for (let j = 0; j < K; j++) {
      if (mode === "prefix") add(j);
      if (mode === "rotate") add((t * K + j) % N);
      if (mode === "sample") {
        seed = next(seed);
        add(Math.floor((seed * N) / 2 ** 32));
      }
      if (mode === "eligible") add(allowed[(t * K + j) % allowed.length]);
      if (mode === "scoreIndex") add(allowed[allowed.length - 1 - j]);
    }
    if (best < 0) misses++;
    else winners.add(best);
    if (best === N - 1) hits++;
    sum += best;
  }
  return {
    mode,
    ms: now() - start,
    coverage: seen.size,
    winners: winners.size,
    misses,
    hits,
    mean: sum / D,
    reads,
  };
}
const policies = [];
for (let round = 0; round < 4; round++)
  for (const key of ["prefix", "rotate", "sample", "eligible", "scoreIndex"])
    policies.push(policy(key));
const sample = () => {
  const { total_physical_size, malloced_memory, total_allocated_bytes } =
    getHeapStatistics();
  return {
    ...process.memoryUsage(),
    total_physical_size,
    malloced_memory,
    total_allocated_bytes,
    peakKiB: process.resourceUsage().maxRSS,
  };
};
const raw = JSON.stringify({
  schema: 2,
  id: "probe",
  modules: [
    {
      id: "lab",
      version: "1",
      places: [{ id: "p" }],
      kinds: [
        {
          id: "a",
          initial: 10000,
          place: "lab.p",
          control: "utility",
          fields: { a: 0, b: 1, c: 2, d: 4 },
          actions: ["lab.go"],
        },
      ],
      actions: [{ id: "go", duration: 1, effects: [["add", "actor.a", 1]] }],
    },
  ],
});
const w = await Foundation.open(raw, 42, undefined, 0);
w.advance(12, 1e6);
global.gc();
const start = sample(),
  t = now();
w.advance(32, 1e6);
const elapsed = now() - t,
  hot = sample(),
  gc = now();
global.gc();
const gcMs = now() - gc,
  retained = sample();
const before = now(),
  save = w.save(),
  saveMs = now() - before,
  serialized = sample();
const imports = [];
for (let i = 0; i < 4; i++) {
  global.gc();
  let gaps = [],
    last = now(),
    begin = last;
  const copy = await Foundation.open(raw, 0, save, 0, async () => {
    gaps.push(now() - last);
    await pause();
    last = now();
  });
  gaps.push(now() - last);
  imports.push({
    ms: now() - begin,
    segments: gaps.length,
    maxMs: Math.max(...gaps),
    memory: sample(),
  });
  assert.equal(copy.save(), save);
}
console.log(
  JSON.stringify(
    {
      commit: process.env.GETS_COMMIT,
      node: process.version,
      cpu: os.cpus()[0].model,
      N,
      K,
      D,
      policies,
      start,
      elapsed,
      hot,
      gcMs,
      retained,
      saveMs,
      bytes: save.length,
      serialized,
      imports,
    },
    null,
    2,
  ),
);
