import { compile } from "../core/nexus.ts";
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
        "answers",
        "party",
        "limit",
      ].map((k) => [k, { type: "string" }]),
    ),
  });
  if (
    [
      "module",
      "validate",
      "compose",
      "scaffold",
      "migrate",
      "explain",
    ].includes(cmd)
  )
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
    [
      "run",
      "inspect",
      "form",
      "create",
      "preview",
      "controllers",
      "interactions",
      "capabilities",
    ].includes(cmd),
    "run | verify | inspect | experiment | report",
  );
  const raw = sample(
    name,
    o.population === undefined ? undefined : Number(o.population),
  );
  if (cmd === "form" || cmd === "capabilities") {
    const n = compile(raw);
    return output(
      cmd === "form"
        ? n.spec
        : n.data.modules.map(
            ({ id, version, api, capabilities, budget, needs }) => ({
              id,
              version,
              api,
              needs,
              capabilities,
              budget,
              used: n.usage[id],
            }),
          ),
    );
  }
  const seed = Number(o.seed ?? 42),
    load = o.load ? read(o.load, 67108864) : undefined,
    trace = Number(o.trace ?? 96);
  if (cmd === "create") check(!load, "create starts a new world");
  const w =
    o.answers || cmd === "create"
      ? await Foundation.open(
          raw,
          seed,
          load,
          trace,
          undefined,
          o.answers ? JSON.parse(read(o.answers, 65536)) : {},
        )
      : await openWorld(raw, seed, load, trace);
  if (o.party !== undefined)
    w.assign(o.party === "none" ? [] : o.party.split(",").map(Number));
  if (["create", "preview", "controllers", "interactions"].includes(cmd)) {
    check(w.controllers, "requires ANIMA");
    if (o.save) writeFileSync(o.save, w.save(), { flag: "wx" });
    if (cmd === "controllers") return output(w.controllers);
    if (cmd === "interactions")
      return output(w.options(Number(o.actor ?? w.controllers.party[0])));
    const ids =
      cmd === "create" ? w.controllers.party : w.list(Number(o.limit ?? 20));
    return output({
      controllers: w.controllers,
      rows: ids.map((id) => w.inspect(id)),
    });
  }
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
