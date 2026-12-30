import { readFileSync, statSync } from "node:fs";
import { Engine } from "../core/engine.ts";
import {
  readPackage,
  PACKAGE_BYTES,
  SAVE_BYTES,
  check,
} from "../core/schema.ts";
export function read(path, limit = SAVE_BYTES) {
  const info = statSync(path);
  check(info.isFile() && info.size <= limit, "input file size");
  return readFileSync(path, "utf8");
}
export function sample(name = "petri-dish", population) {
  const raw = read(
    ["petri-dish", "relay"].includes(name)
      ? new URL("../../games/" + name + ".json", import.meta.url)
      : name,
    PACKAGE_BYTES,
  );
  if (population === undefined) return raw;
  const g = readPackage(raw);
  check(
    Number.isInteger(population) &&
      population >= 2 &&
      population <= 10000 &&
      g.groups.length === 2 &&
      g.groups[0].count === 1,
    "population override",
  );
  g.groups[1].count = population - 1;
  return JSON.stringify(g);
}
export async function start(n, trace = 96, seed = 42) {
  return Engine.open(sample("petri-dish", n), seed, undefined, trace);
}
