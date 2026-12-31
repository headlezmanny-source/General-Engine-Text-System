import { Foundation } from "../packages/core/foundation.ts";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
const file = readFileSync("games/anima/modules/academy.json", "utf8");
const rows = [],
  core = execFileSync("git", ["rev-parse", "HEAD:packages/core"], {
    encoding: "utf8",
  }).trim();
assert.equal(core, "87637f038f85c973d271eb899a7670f74617dd50");
for (let round = 0; round < 4; round++)
  for (const active of round % 2 ? [true, false] : [false, true]) {
    const g = JSON.parse(readFileSync("games/anima/base.json", "utf8"));
    if (active) g.modules.push(JSON.parse(file));
    const raw = JSON.stringify(g);
    const t = performance.now();
    let w;
    for (let i = 0; i < 20; i++)
      w = await Foundation.open(raw, 42, undefined, 0);
    const opened = performance.now();
    w.advance(8760);
    const ms = performance.now() - opened;
    rows.push({
      round,
      active,
      open20Ms: opened - t,
      ms,
      stats: w.stats,
      bytes: w.save().length,
      hash: await w.fingerprint(),
    });
  }
console.log(
  JSON.stringify(
    {
      core,
      node: process.version,
      moduleBytes: Buffer.byteLength(file),
      seed: 42,
      rows,
    },
    null,
    2,
  ),
);
