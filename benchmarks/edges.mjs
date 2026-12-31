// Vary stored edges while holding vertices, definitions, queries and seed fixed.
import { Foundation } from "../packages/core/foundation.ts";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import os from "node:os";
const raw = JSON.stringify({
  schema: 2,
  id: "scale",
  modules: [
    {
      id: "grid",
      version: "1",
      relations: [{ id: "next", fields: { weight: 1 } }],
      places: [{ id: "floor" }],
      kinds: [
        {
          id: "node",
          control: "manual",
          place: "grid.floor",
          initial: 10000,
          actions: ["grid.join"],
        },
      ],
      actions: [
        {
          id: "join",
          duration: 1,
          target: "grid.node",
          effects: [["link", "grid.next"]],
        },
      ],
    },
  ],
});
const now = () => performance.now(),
  rows = [];
async function round(edges, trial) {
  const w = await Foundation.open(raw, 42, undefined, 0);
  global.gc?.();
  const before = process.memoryUsage(),
    start = now(),
    cpu = process.cpuUsage();
  for (let id = 1; id <= edges; id++)
    w.intent(id, "grid.join", (id % 10000) + 1);
  w.advance(1);
  const ms = now() - start,
    used = process.cpuUsage(cpu);
  assert.equal(w.stats.edges, edges);
  const live = process.memoryUsage();
  global.gc?.();
  const after = process.memoryUsage();
  const times = [];
  for (let j = 0; j < 10; j++) {
    let count = 0;
    const t = now();
    for (let id = 1; id <= 10000; id++) count += w.neighbors(id).length;
    times.push(now() - t);
    assert.equal(count, 2 * edges);
  }
  const save = w.save();
  const copy = await Foundation.open(raw, 0, save, 0);
  assert.equal(copy.save(), save);
  times.sort((a, b) => a - b);
  if (trial)
    rows.push({
      trial,
      vertices: 10000,
      edges,
      ms,
      cpuMs: (used.user + used.system) / 1000,
      before,
      live,
      after,
      peakKiB: process.resourceUsage().maxRSS,
      bytes: Buffer.byteLength(save),
      queryMs: times,
      hash: await w.fingerprint(),
    });
}
await round(1000, 0);
for (let trial = 1; trial <= 3; trial++)
  for (const edges of trial === 2 ? [10000, 1000, 0] : [0, 1000, 10000])
    await round(edges, trial);
console.log(
  JSON.stringify(
    {
      node: process.version,
      cpu: os.cpus()[0].model,
      seed: 42,
      gc: !!global.gc,
      commit:
        process.env.GETS_COMMIT ||
        execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      rows,
    },
    null,
    2,
  ),
);
