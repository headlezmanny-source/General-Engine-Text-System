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
    JSON.stringify(z.toJSONSchema(schema), null, 2) + "\n",
  );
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
