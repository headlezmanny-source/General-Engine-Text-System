import { Foundation } from "../packages/core/foundation.ts";
import { compile } from "../packages/core/nexus.ts";
import { strict as assert } from "node:assert";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const seed = 42,
  now = () => performance.now(),
  report = {
    commit: git("rev-parse", "HEAD"),
    core: git("rev-parse", "HEAD:packages/core"),
    seed,
    node: process.version,
    os: [os.type(), os.release(), os.arch()],
    cpu: os.cpus()[0].model,
    parallel: os.availableParallelism(),
    ram: os.totalmem(),
    rows: [],
  };
const sample = () => ({
  ...process.memoryUsage(),
  peakKiB: process.resourceUsage().maxRSS,
});
const fixture = (k) =>
  JSON.parse(readFileSync("games/anima/" + k + ".json", "utf8"));
const open = (g, s = seed, trace = 0) =>
  Foundation.open(JSON.stringify(g), s, undefined, trace);
const rec = (test, result) => report.rows.push({ test, ...result });
function population(n, mode = "generated") {
  const g = fixture("base"),
    m = g.modules[0];
  g.entry = { mode: "observer" };
  m.people = [];
  m.profiles = [
    { id: "plain", kind: "port.member", values: { "port.skill": 4 } },
  ];
  m.budget = 1024;
  m.attributes = m.attributes.filter((f) => f.type !== "ref");
  m.generators[0].profiles = [["port.plain", 1]];
  m.batches[0].count = n;
  m.events = [];
  m.kinds[1].actions = ["port.work"];
  m.actions = [
    { id: "work", duration: 72, effects: [["add", "world.entries", 1]] },
  ];
  if (mode !== "generated") {
    m.batches = [];
    if (mode === "named")
      m.people = Array.from({ length: n }, (_, i) => ({
        id: "a" + i,
        kind: "port.member",
        name: "R" + i,
        profile: "port.plain",
        bio: "x".repeat(256),
      }));
    else m.kinds[1].initial = n;
  }
  return g;
}
async function creation(n, mode, round) {
  const g = population(n, mode),
    raw = JSON.stringify(g);
  global.gc();
  const before = sample(),
    t = now(),
    w = await Foundation.open(raw, seed, undefined, 0),
    ms = now() - t;
  global.gc();
  const after = sample();
  assert.equal(w.stats.population, n);
  rec("creation", {
    n,
    mode,
    round,
    ms,
    perSec: (1000 * n) / ms,
    retainedDelta: after.heapUsed - before.heapUsed,
    sourceBytes: Buffer.byteLength(raw),
    before,
    after,
    saveBytes: w.save().length,
  });
}
async function century() {
  const g = population(1000),
    warm = await open(g);
  warm.advance(720);
  const w = await open(g);
  for (const year of [1, 10, 50, 100]) {
    const start = w.stats.events,
      t = now();
    while (w.time < year * 8760)
      w.advance(Math.min(year * 8760, w.time + 7200), 200000);
    const ms = now() - t,
      events = w.stats.events - start,
      save = w.save(),
      hash = await w.fingerprint();
    const copy = await Foundation.open(JSON.stringify(g), 0, save, 0);
    assert.equal(copy.save(), save);
    assert.equal(w.stats.population, 1000);
    global.gc();
    rec("century", {
      year,
      events,
      ms,
      rate: (events * 1000) / ms,
      hash,
      bytes: save.length,
      stats: w.stats,
      memory: sample(),
    });
  }
}
async function pairs() {
  for (let seed = 1; seed <= 20; seed++) {
    for (const modules of [
      [],
      ["conflict"],
      ["conflict", "law"],
      ["conflict", "law", "service"],
      ["conflict", "law", "service", "social"],
    ]) {
      const g = fixture("council");
      g.modules = g.modules.filter(
        (m) => m.id === "port" || modules.includes(m.id),
      );
      const w = await open(g, seed, seed === 1 ? 512 : 0);
      w.advance(72);
      const hash = await w.fingerprint(),
        r = await open(g, seed);
      r.advance(36);
      const end = await Foundation.open(JSON.stringify(g), 0, r.save(), 0);
      end.advance(72);
      assert.equal(await end.fingerprint(), hash);
      if (modules.includes("law")) assert(w.stats.world.opened > 0);
      if (modules.includes("service"))
        assert.equal(
          w.stats.world.handled + w.stats.world.demand,
          w.stats.world.opened,
        );
      else assert(!("demand" in w.stats.world));
      rec("pair", {
        seed,
        modules,
        hash,
        stats: w.stats,
        metrics: w.metrics,
        bytes: w.save().length,
      });
      if (seed === 1 && modules.length === 4) {
        const h = w.history();
        report.trace = h.filter((t) => t.time <= 9).slice(0, 65);
        report.failures = Object.fromEntries(
          Object.entries(
            Object.groupBy(
              h.filter((t) => ["rollback", "cancel"].includes(t.kind)),
              (t) => t.detail,
            ),
          ).map(([k, x]) => [k, x.length]),
        );
      }
    }
  }
}
async function stress() {
  for (let round = 0; round < 4; round++) {
    for (const mode of ["plain", "named", "generated"])
      await creation(500, mode, round);
    await creation(10000, "generated", round);
    const g = population(1000);
    g.entry = { mode: "party", limit: 2, eligible: ["port.member"] };
    const w = await open(g);
    let t = now();
    for (let i = 0; i < 20000; i++)
      w.assign([1 + (i % 1000), 1 + ((i + 1) % 1000)]);
    rec("controllers", {
      round,
      ms: now() - t,
      changes: 20000,
      stats: w.stats,
      memory: sample(),
    });
    for (const n of [1, 16, 64, 128]) {
      const g = population(1);
      for (let i = 1; i < n; i++)
        g.modules.push({
          id: "m" + i,
          version: "1",
          api: 1,
          capabilities: ["state"],
          budget: 1,
          world: { ["v" + i]: 0 },
        });
      const raw = JSON.stringify(g);
      t = now();
      for (let i = 0; i < 20; i++) compile(raw);
      rec("compose", { n, round, ms: now() - t, compiles: 20 });
    }
    for (const n of round % 2 ? [32, 0] : [0, 32]) {
      const g = population(1000);
      for (let i = 0; i < n; i++)
        g.modules.push({
          id: "m" + i,
          version: "1",
          api: 1,
          capabilities: [],
          budget: 1,
        });
      const w = await open(g);
      w.advance(720);
      const before = w.stats.events;
      t = now();
      w.advance(15120, 220000);
      rec("inactive", {
        round,
        n,
        ms: now() - t,
        events: w.stats.events - before,
        stats: w.stats,
      });
    }
    const h = fixture("council");
    h.modules[0].batches[0].count = 180;
    h.modules[0].generators[0].tries = 16;
    const c = await open(h);
    t = now();
    c.advance(720, 1000000);
    rec("heterogeneous", {
      round,
      ms: now() - t,
      stats: c.stats,
      metrics: c.metrics,
      memory: sample(),
      hash: await c.fingerprint(),
    });
    const p = fixture("modern");
    p.modules[0].batches = [];
    p.modules[0].events = [];
    delete p.entry.creator.after;
    const a = await open(p);
    t = now();
    for (let i = 0; i < 10000; i++) {
      a.intent(3, "social.ask", 1);
      a.withdraw(3);
    }
    rec("withdraw", {
      round,
      ms: now() - t,
      stats: a.stats,
      metrics: a.metrics,
    });
    assert.equal(a.stats.queue, 1);
  }
}
if (process.argv[2] === "century") await century();
else if (process.argv[2] === "pairs") await pairs();
else await stress();
console.log(JSON.stringify(report, null, 2));
