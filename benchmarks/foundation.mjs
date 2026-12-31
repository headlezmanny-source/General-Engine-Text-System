import { Foundation } from "../packages/core/foundation.ts";
import { readBundle } from "../packages/core/modules.ts";
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
const mode = process.argv[2] ?? "stress",
  seed = 42,
  now = () => performance.now(),
  start = now();
const report = {
  mode,
  commit:
    process.env.GETS_COMMIT ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  node: process.version,
  cpu: os.cpus()[0].model,
  threads: os.availableParallelism(),
  os: [os.type(), os.arch(), os.release()],
  ram: os.totalmem(),
  seed,
  gc: !!global.gc,
  rows: [],
};
function flush() {
  if (process.env.OUT)
    writeFileSync(process.env.OUT, JSON.stringify(report, null, 2) + "\n");
}
function measure(xs) {
  const times = xs.slice().sort((a, b) => a - b),
    ms = times.reduce((a, b) => a + b, 0);
  const p = (q) => times[Math.ceil(q * times.length) - 1];
  return { ms, samples: times.length, p50: p(0.5), p95: p(0.95), p99: p(0.99) };
}
function usage() {
  const { rss, heapUsed, heapTotal, external } = process.memoryUsage();
  return {
    rss,
    heapUsed,
    heapTotal,
    external,
    peakKiB: process.resourceUsage().maxRSS,
  };
}
function cpu(base) {
  const x = process.cpuUsage(base);
  return (x.user + x.system) / 1000;
}
function fixture(n) {
  const sites = n / 20;
  const m = {
    id: "laboratory",
    version: "1",
    places: [],
    kinds: [],
    actions: [],
    items: [{ id: "packet" }],
    world: { cycles: 0 },
    events: [
      {
        id: "pulse",
        start: 24,
        every: 24,
        effects: [["add", "world.cycles", 1]],
      },
    ],
    relations: [{ id: "route", fields: { loads: 0 } }],
  };
  for (let i = 0; i < sites; i++) {
    const place = "laboratory.p" + i;
    m.places.push({ id: "p" + i });
    m.kinds.push(
      { id: "hub" + i, initial: 1, fields: { total: 0 }, capacity: 1, place },
      {
        id: "node" + i,
        initial: 19,
        control: "utility",
        capacity: 1,
        place,
        actions: ["laboratory.send" + i],
      },
    );
    m.actions.push({
      id: "send" + i,
      target: "laboratory.hub" + i,
      duration: 72,
      score: ["edge", "laboratory.route", "loads"],
      effects: [
        [
          "if",
          ["not", ["linked", "laboratory.route", 0]],
          [["link", "laboratory.route"]],
        ],
        ["give", "actor", "laboratory.packet", 1],
        ["transfer", "actor", "target", "laboratory.packet", 1],
        ["take", "target", "laboratory.packet", 1],
        ["add", "target.total", 1],
        ["adjust", "laboratory.route", "loads", 1],
      ],
    });
  }
  if (n === 10000) {
    // Preserve 500 destinations and 9500 senders without exceeding per-module authoring budgets.
    const modules = Array.from({ length: 10 }, (_, i) => {
      const id = "region" + i;
      const part = {
        ...m,
        id,
        places: m.places.slice(i * 50, i * 50 + 50),
        kinds: m.kinds.slice(i * 100, i * 100 + 100),
        actions: m.actions.slice(i * 50, i * 50 + 50),
      };
      if (i) {
        part.events = [];
        part.world = {};
      }
      return JSON.parse(
        JSON.stringify(part).replaceAll("laboratory.", id + "."),
      );
    });
    return JSON.stringify({ schema: 2, id: "net", modules });
  }
  return JSON.stringify({ schema: 2, id: "net", modules: [m] });
}
async function record(label, raw, w, day, windows, elapsed, cpuMs) {
  const before = usage();
  global.gc?.();
  const after = usage(),
    t = now(),
    save = w.save(),
    lt = now(),
    restored = await Foundation.open(raw, seed, save, 0),
    end = now();
  const hash = await w.fingerprint();
  assert.equal(hash, await restored.fingerprint());
  const { entities } = w.snapshot();
  const inventory = entities.reduce(
    (n, e) => n + Object.values(e.bag).reduce((s, b) => s + b.n, 0),
    0,
  );
  const rate =
    (windows.reduce((s, x) => s + x.events, 0) * 1000) /
    windows.reduce((s, x) => s + x.ms, 0);
  const row = {
    label,
    day,
    content: w.hash,
    elapsed,
    cpuMs,
    windows,
    rate,
    before,
    after,
    bytes: Buffer.byteLength(save),
    saveMs: lt - t,
    loadMs: end - lt,
    hash,
    inventory,
    metrics: w.metrics,
    ...w.stats,
  };
  report.rows.push(row);
  flush();
  console.error(
    label,
    day,
    row.events,
    Math.round(rate),
    row.edges,
    row.failures,
  );
  return restored;
}
async function horizon(n, targets, label, trace = 0) {
  const raw = fixture(n);
  let w = await Foundation.open(raw, seed, undefined, trace);
  w.advance(24 * 30);
  w = await Foundation.open(raw, seed, undefined, trace);
  const t = now(),
    base = process.cpuUsage();
  let day = 0;
  for (const target of targets) {
    const windows = [];
    while (day < target - 150) {
      w.advance(++day * 24);
      assert.ok(now() - start < 600000, "600s budget exhausted");
    }
    while (day < target) {
      const times = [],
        before = w.stats.events;
      for (let i = 0; i < 30 && day < target; i++) {
        const begin = now();
        w.advance(++day * 24);
        times.push(now() - begin);
      }
      const events = w.stats.events - before;
      const x = measure(times);
      windows.push({ ...x, events, rate: (events * 1000) / x.ms });
    }
    const stats = w.stats;
    assert.equal(stats.failures, 0);
    assert.equal(stats.queue, (n * 19) / 20 + 1);
    assert.equal(stats.edges, (n * 19) / 20);
    const snap = w.snapshot();
    assert.equal(
      snap.edges.reduce((x, y) => x + y.values.loads, 0),
      snap.entities.reduce((x, y) => x + (y.values.total ?? 0), 0),
    );
    const copy = await record(
      label,
      raw,
      w,
      day,
      windows,
      now() - t,
      cpu(base),
    );
    if (label === "resume") w = copy;
  }
}
async function stress() {
  const base = {
    id: "bench",
    version: "1",
    places: [{ id: "p" }],
    items: [{ id: "token" }],
    relations: [{ id: "r", fields: { value: 0 }, directed: false }],
    events: [{ id: "tick", effects: [["add", "world.count", 1]] }],
    world: { count: 0 },
  };
  for (let round = 1; round <= 3; round++) {
    for (const n of [100, 1000, 10000]) {
      const raw = JSON.stringify({
        schema: 2,
        id: "sparse",
        modules: [
          {
            ...base,
            kinds: [
              {
                id: "member",
                initial: n,
                place: "bench.p",
                control: "manual",
                actions: ["bench.pair"],
              },
            ],
            actions: [
              {
                id: "pair",
                duration: 1,
                target: "bench.member",
                effects: [["link", "bench.r"]],
              },
            ],
          },
        ],
      });
      const w = await Foundation.open(raw, seed, undefined, 0),
        times = [],
        baseCpu = process.cpuUsage(),
        begin = now();
      for (let i = 1; i <= n; i += 2) {
        const t = now();
        w.intent(i, "bench.pair", i + 1);
        times.push(now() - t);
      }
      w.advance(1);
      const elapsed = now() - begin;
      assert.equal(w.stats.edges, n / 2);
      const t = now();
      for (let i = 1; i <= n; i++) assert.equal(w.neighbors(i).length, 1);
      const lookupMs = now() - t;
      await record(
        "sparse-" + round,
        raw,
        w,
        1,
        [{ ...measure(times), ms: elapsed, lookupMs, events: n / 2 }],
        elapsed,
        cpu(baseCpu),
      );
    }
    for (const label of ["churn", "inventory", "storm"]) {
      let m = { ...base };
      if (label === "churn") {
        m.kinds = [
          {
            id: "member",
            initial: 100,
            place: "bench.p",
            control: "utility",
            actions: ["bench.renew"],
          },
        ];
        m.actions = [
          {
            id: "renew",
            duration: 8,
            effects: [
              ["remove", "actor"],
              ["spawn", "bench.member"],
            ],
          },
        ];
      } else if (label === "inventory") {
        m.kinds = [
          {
            id: "source",
            initial: 1,
            control: "utility",
            place: "bench.p",
            capacity: 1,
            stock: { "bench.token": 1 },
            actions: ["bench.send", "bench.receive"],
          },
          { id: "sink", initial: 1, place: "bench.p", capacity: 1 },
        ];
        m.actions = ["send", "receive"].map((id, i) => {
          const sides = i ? ["target", "actor"] : ["actor", "target"];
          return {
            id,
            duration: 1,
            target: "bench.sink",
            when: ["qty", sides[0], "bench.token"],
            effects: [["transfer", ...sides, "bench.token", 1]],
          };
        });
      } else
        m.events = [
          {
            id: "tick",
            start: 1,
            effects: Array.from({ length: 5 }, () => ["emit", "bench.tick", 1]),
          },
        ];
      const raw = JSON.stringify({
        schema: 2,
        id: "stress",
        spread: 1,
        modules: [m],
      });
      const w = await Foundation.open(raw, seed, undefined, 0),
        times = [],
        baseCpu = process.cpuUsage(),
        begin = now();
      for (let i = 1; i <= (label === "storm" ? 10 : 1000); i++) {
        const t = now();
        w.advance(
          i * (label === "inventory" ? 100 : label === "storm" ? 1 : 9),
        );
        times.push(now() - t);
      }
      const elapsed = now() - begin;
      if (label === "storm")
        assert.ok(w.stats.failures > 0 && w.stats.queue === 0);
      if (label === "churn")
        assert.ok(
          w.stats.population === 100 &&
            w.stats.removed === 100000 &&
            w.stats.queue === 100,
        );
      if (label === "inventory")
        assert.equal(
          w.stats.counts["bench.send"] + w.stats.counts["bench.receive"],
          100000,
        );
      await record(
        label + "-" + round,
        raw,
        w,
        w.time / 24,
        [{ ...measure(times), events: w.stats.events }],
        elapsed,
        cpu(baseCpu),
      );
    }
    for (const n of [1, 32, 128]) {
      const raw = JSON.stringify({
        schema: 2,
        id: "scale",
        modules: Array.from({ length: n }, (_, i) => ({
          id: "m" + i,
          version: "1",
          needs: i ? { ["m" + (i - 1)]: "1" } : {},
          components: [{ id: "c", fields: { x: 1 } }],
        })),
      });
      const times = [],
        baseCpu = process.cpuUsage();
      for (let i = 0; i < 20; i++) {
        const t = now();
        assert.equal(readBundle(raw).db.components.size, n);
        times.push(now() - t);
      }
      report.rows.push({
        label: "modules-" + round,
        n,
        bytes: Buffer.byteLength(raw),
        cpuMs: cpu(baseCpu),
        ...measure(times),
        ...usage(),
      });
    }
  }
  await horizon(
    1000,
    Array.from({ length: 20 }, (_, i) => 30 * (i + 1)),
    "resume",
    96,
  );
  await horizon(1000, [600], "control");
  assert.equal(report.rows.at(-1).hash, report.rows.at(-2).hash);
  for (let i = 0; i < 3; i++) await horizon(10000, [30], "10k-" + i);
}
if (mode === "century") {
  await horizon(1000, [365, 3650, 18250, 36500], "century");
  report.loss = 1 - report.rows.at(-1).rate / report.rows[0].rate;
  if (report.loss > 0.2) process.exitCode = 1;
} else if (mode === "large") await horizon(10000, [30], "10k");
else if (mode === "stress") await stress();
else if (mode === "quick") await horizon(1000, [30], "quick");
else throw Error(mode);
report.totalMs = now() - start;
flush();
console.log(JSON.stringify(report));
