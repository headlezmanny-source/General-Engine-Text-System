import { test } from "node:test";
import { strict as assert } from "node:assert";
import fc from "fast-check";
import { Agenda, compareJobs } from "../packages/core/agenda.ts";
import { readBundle } from "../packages/core/modules.ts";
test("indexed heap cancellation keeps both endpoint indexes", () => {
  fc.assert(
    fc.property(
      fc.array(fc.nat(1000), { minLength: 5, maxLength: 100 }),
      (numbers) => {
        const q = new Agenda(),
          jobs = numbers.map((n, i) => ({
            id: i + 1,
            kind: ["wake", "act", "event"][i % 3],
            owner: (n % 5) + 1,
            target: (n % 7) + 1,
            at: n % 32,
          }));
        for (const job of jobs) q.push(job);
        for (const job of jobs) if (job.id % 3 === 0) q.cancel(job.id);
        for (const job of jobs.filter((j) => j.id % 3).sort(compareJobs)) {
          assert.equal(q.peek(), job);
          q.cancel(job.id);
          assert.ok(
            !q.owned(job.owner).includes(job.id) &&
              !q.targeting(job.target).includes(job.id),
          );
        }
        assert.equal(q.size, 0);
      },
    ),
    { seed: 235, numRuns: 100 },
  );
});
test("module ordering and dependencies", () => {
  const a = { id: "a", version: "1", needs: { z: "2" } },
    z = { id: "z", version: "2" };
  const read = (modules) =>
    readBundle(JSON.stringify({ id: "test", schema: 2, modules })).data;
  assert.deepEqual(read([a, z]), read([z, a]));
  for (const invalid of [
    [a],
    [z, z],
    [a, { ...z, needs: { a: "1" } }],
    [a, { ...z, version: "0" }],
  ])
    assert.throws(() => read(invalid));
});
