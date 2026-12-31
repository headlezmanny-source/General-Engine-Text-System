import { Foundation } from "../packages/core/foundation.ts";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const seed = 42,
  raw = JSON.stringify({
    schema: 3,
    id: "fair",
    spread: 1,
    entry: { mode: "possess", eligible: ["m.observer"] },
    modules: [
      {
        id: "m",
        api: 1,
        version: "1",
        budget: 8,
        capabilities: ["definitions", "population", "attributes", "actions"],
        places: [{ id: "home" }],
        kinds: [
          {
            id: "observer",
            place: "m.home",
            control: "utility",
            initial: 1,
            actions: ["m.choose"],
          },
          { id: "sample", place: "m.home", fields: { wins: 0 } },
        ],
        attributes: [
          {
            id: "weight",
            kind: "m.sample",
            label: "Weight",
            type: "int",
            slot: "w",
            default: 0,
          },
        ],
        generators: [
          {
            id: "scores",
            kind: "m.sample",
            names: [["X", 1]],
            ranges: { "m.weight": [1, 1024] },
          },
        ],
        batches: [{ id: "group", preset: "m.scores", count: 1024 }],
        actions: [
          {
            id: "choose",
            duration: 1,
            target: "m.sample",
            score: "target.w",
            effects: [["add", "target.wins", 1]],
          },
        ],
      },
    ],
  });
// Observe each cursor on a private fork. A busy actor correctly returns no offers.
const probe = await Foundation.open(raw, seed, undefined, 0),
  candidates = new Set();
for (let step = 0; step < 16; step++) {
  const fork = await Foundation.open(raw, 0, probe.save(), 0);
  fork.assign([1]);
  if (step) fork.withdraw(1);
  const offers = fork.options(1);
  assert.equal(offers.length, 64);
  for (const a of offers) candidates.add(a.target);
  probe.advance(step);
  assert.equal(
    probe.inspect(1).pending.target,
    offers.sort((a, b) => b.score - a.score)[0].target,
  );
}
const rounds = [];
for (let i = 0; i < 3; i++) {
  let w = await Foundation.open(raw, seed, undefined, 0);
  const steps = 4096,
    begin = performance.now();
  for (let step = 0; step < steps; step++) {
    w.advance(step);
    if (i === 2 && step === 1900)
      w = await Foundation.open(raw, 0, w.save(), 0);
  }
  const ms = performance.now() - begin;
  const rows = w.snapshot().entities.slice(1),
    total = rows.reduce((s, x) => s + x.values.wins, 0);
  assert.equal(candidates.size, 1024);
  assert.equal(total, steps - 1);
  rounds.push({
    steps,
    ms,
    total,
    actualCoverage: candidates.size,
    winners: rows.filter((x) => x.values.wins > 0).length,
    meanWinnerScore:
      rows.reduce((s, x) => s + x.values.w * x.values.wins, 0) / total,
    maxScore: Math.max(...rows.map((x) => x.values.w)),
    hash: await w.fingerprint(),
  });
}
assert.equal(new Set(rounds.map((x) => x.hash)).size, 1);
console.log(
  JSON.stringify({ node: process.version, seed, commit, rounds }, null, 2),
);
