import { pairs } from "./pairs.mjs";
import { content } from "./content.mjs";
import { openWorld } from "../core/runtime.ts";
import { Foundation } from "../core/foundation.ts";
import { parseArgs } from "node:util";
import { writeFileSync } from "node:fs";
import { Engine } from "../core/engine.ts";
import { check } from "../core/schema.ts";
import { sample, read } from "./load.mjs";
import { experiment } from "./experiment.mjs";
import { strict as assert } from "node:assert";
const output = (x) => console.log(JSON.stringify(x));
async function main() {
  const {
    values: o,
    positionals: [cmd, name, ...files],
  } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(
      [
        "seed",
        "days",
        "population",
        "set",
        "save",
        "load",
        "intent",
        "format",
        "actor",
        "trace",
        "rule",
      ].map((k) => [k, { type: "string" }]),
    ),
  });
  if (["validate", "compose", "scaffold", "migrate", "explain"].includes(cmd))
    return output(await content(cmd, [name, ...files].filter(Boolean), o));
  if (cmd === "pairs") return output(await pairs());
  if (cmd === "experiment") return output(await experiment());
  if (cmd === "report") {
    const r = JSON.parse(read(name));
    return output(
      r.results
        ? r.results.map((x) => ({
            id: x.id,
            days: x.daysDone,
            complete: x.complete,
            loss: x.loss,
            last: x.windows.at(-1).eventsSec,
          }))
        : {
            baseline: r.baseline,
            intervention: r.intervention,
            evidence: r.evidence,
          },
    );
  }
  if (cmd === "verify") {
    for (const game of ["petri-dish", "relay"]) {
      const raw = sample(game),
        w = await Engine.open(raw);
      w.advance(240);
      const resume = await Engine.open(raw, 0, w.save(), 0);
      for (const tick of [240, 720, 2160]) {
        w.advance(tick);
        resume.advance(tick);
        const hash = await w.fingerprint();
        assert.equal(hash, await resume.fingerprint());
        output({ game, tick, hash });
      }
    }
    return;
  }
  check(
    ["run", "inspect"].includes(cmd),
    "run | verify | inspect | experiment | report",
  );
  const raw = sample(
    name,
    o.population === undefined ? undefined : Number(o.population),
  );
  const w = await openWorld(
    raw,
    Number(o.seed ?? 42),
    o.load ? read(o.load, 67108864) : undefined,
    Number(o.trace ?? 96),
  );
  if (cmd === "inspect") {
    const id =
      o.actor && w instanceof Foundation
        ? Number(o.actor)
        : (o.actor ?? w.snapshot().entities[0]?.id);
    return output({
      stats: w.stats,
      actor: id && w.inspect(id),
      neighbors: id && w instanceof Foundation ? w.neighbors(id) : undefined,
      options: id && w.options(id),
      digest: await w.fingerprint(),
    });
  }
  const days = Number(o.days ?? 30);
  check(Number.isInteger(days) && days >= 0 && days <= 36500, "days 0..36500");
  const [day, key, value] = o.set?.split(":") ?? [];
  if (o.set !== undefined)
    check(
      Number.isInteger(+day) && +day >= 0 && +day <= days && key && value,
      "--set DAY:KEY:VALUE",
    );
  if (o.intent) {
    const [id, k] = o.intent.split("=");
    if (w instanceof Foundation) {
      const [action, target] = k.split("@");
      w.intent(Number(id), action, Number(target ?? 0));
    } else w.intent(id, k);
  }
  const trajectory = [],
    times = [];
  const begin = performance.now();
  for (let i = 0; i <= days; i++) {
    if (i) {
      const t = performance.now();
      w.advance(w.time + w.day);
      times.push(performance.now() - t);
    }
    if (+day === i) w.intervene(key, +value);
    if (i % Math.max(1, Math.ceil(days / 100)) === 0 || i === days)
      trajectory.push(w.stats);
  }
  const ms = performance.now() - begin;
  times.sort((a, b) => a - b);
  const save = w.save();
  if (o.save) writeFileSync(o.save, save, { flag: "wx" });
  const result = {
    node: process.version,
    game: w.snapshot().game,
    hash: w.hash,
    seed: w.snapshot().seed,
    days,
    intervention: o.set,
    ms,
    p50: times[Math.ceil(days * 0.5) - 1],
    p95: times[Math.ceil(days * 0.95) - 1],
    p99: times[Math.ceil(days * 0.99) - 1],
    memory: process.memoryUsage(),
    bytes: Buffer.byteLength(save),
    digest: await w.fingerprint(),
    ...w.stats,
    metrics: w.metrics,
    trajectory,
    traceSample: w.history().slice(-6),
  };
  if (o.format === "csv") {
    console.log("time,events,queue," + Object.keys(result.world).join(","));
    for (const r of trajectory)
      console.log(
        [r.time, r.events, r.queue, ...Object.values(r.world)].join(","),
      );
  } else output(result);
}
main().catch((e) => {
  console.error(
    JSON.stringify({
      error: e.code ?? "LAB",
      detail: e.message,
      args: process.argv.slice(2),
    }),
  );
  process.exitCode = 1;
});
