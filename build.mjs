import { Bundle3, Module3, Save3, Answers } from "./packages/core/nexus.ts";
import { Bundle, ModuleSchema } from "./packages/core/modules.ts";
import { Save2 } from "./packages/core/state.ts";
import { Compatibility } from "./packages/core/runtime.ts";
import { build } from "esbuild";
import { z } from "zod";
import { GameSchema, SaveSchema } from "./packages/core/schema.ts";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const read = (p) => readFileSync(p, "utf8");
mkdirSync("dist", { recursive: true });
for (const [name, schema] of Object.entries({
  package: GameSchema,
  save: SaveSchema,
})) {
  writeFileSync(
    "schemas/" + name + "-v1.json",
    JSON.stringify(z.toJSONSchema(schema), null, 2) + "\n",
  );
}
for (const [name, schema] of Object.entries({
  package: Bundle,
  module: ModuleSchema,
  save: Save2,
  compatibility: Compatibility,
})) {
  writeFileSync(
    "schemas/" + name + "-v2.json",
    JSON.stringify(authorSchema(name, schema), null, 2) + "\n",
  );
}
for (const [name, schema] of Object.entries({
  package: Bundle3,
  module: Module3,
  save: Save3,
  answers: Answers,
})) {
  writeFileSync(
    "schemas/" + name + "-v3.json",
    JSON.stringify(authorSchema(name, schema), null, 2) + "\n",
  );
}
// Input schemas include optional defaults and a recursive grammar for private author tools.
// Runtime validation additionally enforces finite budgets and references.
function authorSchema(name, schema) {
  const result = z.toJSONSchema(schema, { io: "input" });
  if (!["package", "module"].includes(name)) return result;
  const module = name === "package" ? result.properties.modules.items : result;
  const tuple = (op, ...args) => ({
    type: "array",
    prefixItems: [{ enum: op.split(" ") }, ...args],
    minItems: args.length + 1,
    maxItems: args.length + 1,
  });
  const side = { enum: ["actor", "target"] },
    key = { type: "string", pattern: "^[A-Za-z][A-Za-z0-9_]{0,23}$" };
  const ref = module.properties.actions.items.properties.target;
  const field = {
    type: "string",
    pattern:
      "^(actor|target|local|location|world)\\.[A-Za-z][A-Za-z0-9_]{0,23}$",
  };
  const x = { $ref: "#/$defs/expression" },
    block = { $ref: "#/$defs/block" };
  result.$defs = {
    expression: {
      anyOf: [
        { type: "integer", minimum: -1e9, maximum: 1e9 },
        field,
        tuple("not", x),
        tuple("+ - * min max == != < > <= >= and or", x, x),
        tuple("qty equipped", side, ref),
        tuple("edge", ref, key),
        tuple("linked", ref, { const: 0 }),
      ],
    },
    block: {
      type: "array",
      maxItems: 32,
      items: {
        anyOf: [
          tuple("if", x, block),
          tuple("let", key, x),
          tuple("assert", x),
          tuple("add set", field, x),
          tuple("give take", side, ref, x),
          tuple("transfer", side, side, ref, x),
          tuple("equip unequip move", side, ref),
          tuple("link unlink spawn", ref),
          tuple("adjust", ref, key, x),
          tuple("remove", side),
          tuple("emit", ref, { type: "integer", minimum: 1, maximum: 1e6 }),
        ],
      },
    },
  };
  for (const key of ["actions", "events"]) {
    const shape = module.properties[key].items.properties;
    shape.effects = block;
    shape.when = x;
    if (key === "actions") shape.score = x;
  }
  if (module.properties.interactions) {
    const shape = module.properties.interactions.items.properties;
    for (const key of ["effects", "costs", "decline"]) shape[key] = block;
    for (const key of ["score", "when", "response", "visible"]) shape[key] = x;
  }
  return result;
}

const js = (
  await build({
    entryPoints: ["packages/player/main.mjs"],
    bundle: true,
    platform: "browser",
    target: "es2022",
    write: false,
    minify: true,
    legalComments: "none",
  })
).outputFiles[0].text;
const hash = createHash("sha256").update(js).digest("base64");
const html = read("packages/player/index.html")
  .replace("HASH", hash)
  .replace(/<script>[^<]*<\/script>/, () => "<script>" + js + "</script>")
  .replace("/*THEME*/", () => read("packages/player/theme.css"))
  .replace("ZOD_NOTICE", () => read("third_party/ZOD.txt"));
writeFileSync("dist/index.html", html);
console.log("Offline player", Buffer.byteLength(html), "bytes");
