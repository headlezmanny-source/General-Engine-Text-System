import { writeFileSync } from "node:fs";
import { read } from "./load.mjs";
import { CONTENT_LIMIT, readBundle, context, tables } from "../core/modules.ts";
import { compile } from "../core/nexus.ts";
import { Foundation } from "../core/foundation.ts";
import { Engine } from "../core/engine.ts";
import { migrateSave } from "../core/runtime.ts";
import { check, decode, canonical } from "../core/schema.ts";
function starter() {
  return {
    schema: 2,
    id: "counter",
    modules: [
      {
        id: "clock",
        version: "1",
        world: { ticks: 0 },
        events: [
          {
            id: "tick",
            start: 1,
            every: 1,
            effects: [["add", "world.ticks", 1]],
          },
        ],
      },
    ],
  };
}
export async function content(cmd, paths, options) {
  const write = (path, data) => {
    check(path, "output required");
    writeFileSync(path, data + "\n", { flag: "wx" });
    return { created: path };
  };
  if (cmd === "module")
    return write(
      paths[0],
      JSON.stringify(
        {
          api: 1,
          id: "addon",
          version: "1",
          capabilities: ["state"],
          budget: 8,
          world: { counter: 0 },
        },
        null,
        2,
      ),
    );
  if (cmd === "scaffold")
    return write(paths[0], JSON.stringify(starter(), null, 2));
  if (cmd === "migrate")
    return write(
      options.save,
      await migrateSave(read(paths[0]), read(options.load)),
    );
  check(
    paths.length && paths.length <= 128,
    "supply a bundle followed by optional module files",
  );
  return inspectFiles(cmd, paths, options);
}
async function inspectFiles(cmd, paths, options) {
  const raw = context(paths.join(" + "), () => {
    let bytes = 0;
    const [root, ...extra] = paths.map((path) =>
      context(path, () => {
        const text = read(path, CONTENT_LIMIT);
        bytes += Buffer.byteLength(text);
        check(bytes <= CONTENT_LIMIT, "combined module size", "LIMIT");
        return decode(text, CONTENT_LIMIT);
      }),
    );
    if (extra.length) {
      check(Array.isArray(root.modules), "first file must be a bundle");
      root.modules.push(...extra);
    }
    return canonical(root);
  });
  const legacy = JSON.parse(raw);
  if (legacy.schema === 1 && cmd === "validate") {
    const w = await Engine.open(raw);
    return { schema: 1, game: legacy.manifest.id, hash: w.hash };
  }
  const ext = legacy.schema === 3 ? compile(raw) : undefined;
  const { data, db } =
    ext?.def ?? context(paths.join(" + "), () => readBundle(raw));
  const w = await Foundation.open(raw);
  const summary = {
    hash: w.hash,
    usage: ext?.usage,
    order: data.modules.map((m) => m.id + "@" + m.version),
    definitions: Object.fromEntries(tables.map((t) => [t, db[t].size])),
  };
  if (cmd === "compose") {
    check(options.save, "use --save PATH");
    writeFileSync(options.save, raw + "\n", { flag: "wx" });
  }
  if (cmd === "explain") {
    const name = options.rule;
    const definition = db.actions.get(name) ?? db.events.get(name);
    check(definition, "unknown action or event " + name);
    return { ...summary, definition };
  }
  return summary;
}
