import { z } from "zod";
import { check, decode, parse, Fault, unique } from "./schema.ts";
export const VERSION = "0.2.0-rc.1",
  CONTENT_LIMIT = 1048576;
export const profiles = {
  small: {
    population: 256,
    jobs: 1024,
    edges: 2048,
    scan: 16,
    modules: 16,
    definitions: 256,
  },
  standard: {
    population: 10000,
    jobs: 20000,
    edges: 20000,
    scan: 64,
    modules: 128,
    definitions: 2048,
  },
};
const name = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,23}$/);
const ref = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_]{0,23}\.[a-zA-Z][a-zA-Z0-9_]{0,23}$/);
const label = z.string().min(1).max(128);
const number = z.int().min(-1e9).max(1e9),
  ticks = z.int().min(1).max(1000000);
const fields = z.record(name, number);
const refs = z.array(ref).max(32);
const item = z.strictObject({
  id: name,
  unique: z.boolean().default(false),
  slot: name.optional(),
});
const arch = z.strictObject({
  id: name,
  using: refs.default([]),
  fields: fields.default({}),
  actions: refs.default([]),
  control: z.enum(["utility", "manual", "passive"]).default("passive"),
  capacity: z.int().min(0).max(1000000).default(0),
  slots: z.array(name).max(8).default([]),
  stock: z.record(ref, ticks).default({}),
  initial: z.int().min(0).max(10000).default(0),
  place: ref,
});
const relation = z.strictObject({
  id: name,
  directed: z.boolean().default(true),
  limit: z.int().min(1).max(256).default(128),
  fields,
});
const location = z.strictObject({
  id: name,
  fields: fields.default({}),
  exits: refs.default([]),
});
const code = z.array(z.array(z.unknown()).min(1).max(6)).max(32);
const expr = z.union([
  number,
  z.string().max(64),
  z.array(z.unknown()).min(2).max(6),
]);
const action = z.strictObject({
  id: name,
  label: label.optional(),
  target: ref.optional(),
  at: ref.optional(),
  when: expr.default(1),
  score: expr.default(0),
  priority: number.default(0),
  inertia: number.default(0),
  duration: ticks,
  cooldown: z.int().min(0).max(1000000).default(0),
  effects: code,
});
const event = z.strictObject({
  id: name,
  start: ticks.optional(),
  every: ticks.optional(),
  on: z.enum(["create", "delete", "finish"]).optional(),
  filter: ref.optional(),
  when: expr.default(1),
  effects: code,
});
const list = <T extends z.ZodType>(v: T) => z.array(v).max(512).default([]);
export const ModuleSchema = z.strictObject({
  id: name,
  version: label,
  needs: z.record(name, label).default({}),
  world: fields.default({}),
  places: list(location),
  components: list(z.strictObject({ id: name, fields })),
  kinds: list(arch),
  items: list(item),
  relations: list(relation),
  actions: list(action),
  events: list(event),
});
export const Bundle = z.strictObject({
  schema: z.literal(2),
  id: name,
  profile: z.enum(["small", "standard"]).default("standard"),
  day: ticks.default(24),
  spread: ticks.default(12),
  idle: ticks.default(6),
  modules: z.array(ModuleSchema).min(1).max(128),
});
export type Package = z.infer<typeof Bundle>;
export type Module = z.infer<typeof ModuleSchema>;
export type Kind = z.infer<typeof arch>;
export type Action2 = z.infer<typeof action>;
export type Event2 = z.infer<typeof event>;
export type Bag = Record<string, number>;
export const tables = [
  "places",
  "components",
  "kinds",
  "items",
  "relations",
  "actions",
  "events",
] as const;
type Table = (typeof tables)[number];
export type Catalog = { [K in Table]: Map<string, Module[K][number]> };
export type Limits = typeof profiles.standard;
export function integer(n: unknown): number {
  check(
    typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) <= 1e9,
    "integer overflow",
  );
  return n === 0 ? 0 : n;
}
export function context<T>(path: string, f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof Fault) throw new Fault(e.code, path + " / " + e.message);
    throw e;
  }
}
export function readBundle(
  raw: string,
  grants?: ReadonlyMap<string, string[]>,
) {
  const input = decode(raw, CONTENT_LIMIT);
  check(
    Array.isArray(input?.modules) && input.modules.length <= 128,
    "module count",
  );
  for (const m of input.modules) {
    for (const t of tables)
      if (m?.[t] !== undefined)
        check(
          Array.isArray(m[t]) && m[t].length <= 512,
          String(m.id) + " / " + t + " list limit",
        );
  }
  for (const m of input.modules) {
    check(m && typeof m === "object", "module object");
    check(
      !["actor", "target", "local", "world", "location"].includes(m.id),
      "reserved module namespace " + m.id,
    );
  }
  const data = parse(Bundle, input);
  const mods = unique(data.modules),
    limits = profiles[data.profile],
    visiting = new Set<string>(),
    done = new Set<string>();
  check(mods.size <= limits.modules, "module budget", "LIMIT");
  function visit(id: string) {
    if (done.has(id)) return;
    check(!visiting.has(id), id + " cyclic dependency");
    visiting.add(id);
    const mod = mods.get(id)!;
    for (const dep of Object.keys(mod.needs).sort()) {
      check(
        mods.get(dep)?.version === mod.needs[dep],
        id + " needs " + dep + "@" + mod.needs[dep],
      );
      visit(dep);
    }
    visiting.delete(id);
    done.add(id);
  }
  for (const id of [...mods.keys()].sort()) visit(id);
  data.modules = [...done].map((k) => mods.get(k)!);
  const db = Object.fromEntries(tables.map((k) => [k, new Map()])) as Catalog;
  const world: Bag = {};
  let count = 0,
    population = 0;
  for (const m of data.modules) {
    merge(world, m.world, m.id + ".world");
    for (const t of tables)
      for (const row of m[t]) {
        const id = m.id + "." + row.id;
        check(!db[t].has(id), t + " duplicate " + id);
        check(++count <= limits.definitions, "definition budget", "LIMIT");
        (db[t] as Map<string, unknown>).set(id, row);
      }
  }
  const locationFields = new Set(
    [...db.places.values()].flatMap((p) => Object.keys(p.fields)),
  );
  for (const m of data.modules) {
    function requireRef(t: Table, key: unknown) {
      check(
        typeof key === "string" && db[t].has(key),
        t + " unknown " + String(key).slice(0, 70),
      );
      const owner = key.split(".")[0];
      check(
        owner === m.id || Object.hasOwn(m.needs, owner),
        "undeclared dependency " + owner,
      );
    }
    for (const p of m.places)
      for (const dest of p.exits)
        context(m.id + "." + p.id, () => requireRef("places", dest));
    for (const k of m.kinds)
      context(m.id + ".kinds." + k.id, () => {
        population += k.initial;
        requireRef("places", k.place);
        const composed = { ...k.fields };
        for (const c of k.using) {
          requireRef("components", c);
          merge(composed, db.components.get(c)!.fields, c);
        }
        for (const a of k.actions) requireRef("actions", a);
        for (const a of grants?.get(m.id + "." + k.id) ?? []) {
          check(db.actions.has(a), "unknown grant " + a);
          k.actions.push(a);
        }
        check(
          new Set(k.actions).size === k.actions.length,
          "duplicate binding",
        );
        check(
          Object.keys(composed).length <= 24 &&
            k.actions.length <= 24 &&
            Object.keys(k.stock).length <= 16 &&
            new Set(k.slots).size === k.slots.length,
          "component or slot limit",
        );
        for (const [i, n] of Object.entries(k.stock)) {
          requireRef("items", i);
          check(!db.items.get(i)!.unique || n === 1, "unique stock " + i);
        }
        check(
          Object.values(k.stock).reduce((s, n) => s + n, 0) <= k.capacity,
          "initial capacity",
        );
      });
    for (const r of m.relations)
      check(
        Object.keys(r.fields).length <= 8,
        m.id + "." + r.id + " edge attribute limit",
      );
    for (const a of m.actions)
      context(m.id + ".actions." + a.id, () => {
        if (a.target) requireRef("kinds", a.target);
        if (a.at) requireRef("places", a.at);
        validateCode(a, requireRef, world, db, locationFields);
      });
    for (const e of m.events)
      context(m.id + ".events." + e.id, () => {
        check(!e.every || !!e.start, "every requires start");
        if (e.filter) {
          check(e.on, "filter requires subscription");
          requireRef(e.on === "finish" ? "actions" : "kinds", e.filter);
        }
        validateCode(e, requireRef, world, db, locationFields);
      });
  }
  check(population <= limits.population, "population budget", "LIMIT");
  // A cross-module binding must be valid for each acting archetype.
  const attributes = (k: Kind) =>
    Object.assign(
      {},
      k.fields,
      ...k.using.map((c) => db.components.get(c)!.fields),
    );
  for (const [id, k] of db.kinds)
    for (const key of k.actions) {
      const a = db.actions.get(key)!;
      const verify = (x: unknown) => {
        if (Array.isArray(x)) x.forEach(verify);
        else if (typeof x === "string" && /^(actor|target)\./.test(x)) {
          const [side, name] = x.split(".");
          const kind =
            side === "actor" ? k : a.target && db.kinds.get(a.target);
          check(
            kind && Object.hasOwn(attributes(kind), name),
            id + " / " + key + " unknown field " + x,
          );
        }
      };
      verify([a.when, a.score, a.effects]);
    }
  return { data, db, world, limits, attributes };
}
function merge(to: Bag, from: Bag, where: string) {
  for (const [k, v] of Object.entries(from)) {
    check(!Object.hasOwn(to, k), where + " field conflict " + k);
    to[k] = v;
  }
}
function validateCode(
  rule: Action2 | Event2,
  ref: (table: Table, k: unknown) => void,
  world: Bag,
  db: Catalog,
  locationFields: Set<string>,
) {
  let nodes = 0;
  const locals = new Set<string>();
  const side = (k: unknown) =>
    check(
      k === "actor" || (k === "target" && "target" in rule && rule.target),
      "unbound entity " + String(k),
    );
  function field(k: unknown, write = false) {
    check(
      typeof k === "string" &&
        /^(actor|target|world|location|local)\.[a-zA-Z][a-zA-Z0-9_]{0,23}$/.test(
          k,
        ),
      "field " + String(k),
    );
    const [scope, key] = k.split(".");
    if (scope === "location") check(locationFields.has(key), "unknown " + k);
    if (scope === "world") check(Object.hasOwn(world, key), "unknown " + k);
    if (scope === "local") check(!write && locals.has(key), "undefined " + k);
    if (scope === "actor" || scope === "target") side(scope);
  }
  function expression(x: unknown, d = 0) {
    check(++nodes <= 192 && d <= 8, "expression budget", "LIMIT");
    if (typeof x === "number") {
      integer(x);
      return;
    }
    if (typeof x === "string") {
      field(x);
      return;
    }
    check(Array.isArray(x), "expression");
    const [op, a, b] = x;
    check(typeof op === "string", "expression operator");
    if (op === "not" && x.length === 2) {
      expression(a, d + 1);
      return;
    }
    check(x.length === 3, "operator arity " + op);
    if (op === "qty" || op === "equipped") {
      side(a);
      ref("items", b);
      return;
    }
    if (op === "edge" || op === "linked") {
      side("target");
      ref("relations", a);
      check(
        op === "linked"
          ? b === 0
          : typeof b === "string" &&
              Object.hasOwn(db.relations.get(a)!.fields, b),
        "edge field",
      );
      return;
    }
    check(
      [
        "+",
        "-",
        "*",
        "min",
        "max",
        "==",
        "!=",
        "<",
        ">",
        "<=",
        ">=",
        "and",
        "or",
      ].includes(op),
      "operator " + String(op),
    );
    expression(a, d + 1);
    expression(b, d + 1);
  }
  function block(xs: unknown, d = 0) {
    check(
      Array.isArray(xs) && d <= 4 && xs.length <= 32,
      "block budget",
      "LIMIT",
    );
    for (const x of xs) {
      check(Array.isArray(x) && ++nodes <= 192, "instruction budget", "LIMIT");
      const [op, a, b, c, v] = x;
      const arity = (n: number) => check(x.length === n + 1, "arity " + op);
      switch (op) {
        case "if":
          arity(2);
          expression(a);
          block(b, d + 1);
          break;
        case "let":
          arity(2);
          check(
            !d &&
              typeof a === "string" &&
              /^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(a) &&
              !locals.has(a),
            "local declaration",
          );
          expression(b);
          locals.add(a);
          break;
        case "assert":
          arity(1);
          expression(a);
          break;
        case "add":
        case "set":
          arity(2);
          field(a, true);
          expression(b);
          break;
        case "give":
        case "take":
          arity(3);
          side(a);
          ref("items", b);
          expression(c);
          break;
        case "transfer":
          arity(4);
          side(a);
          side(b);
          ref("items", c);
          expression(v);
          break;
        case "equip":
        case "unequip":
          arity(2);
          side(a);
          ref("items", b);
          break;
        case "link":
        case "unlink":
          arity(1);
          side("target");
          ref("relations", a);
          break;
        case "adjust":
          arity(3);
          side("target");
          ref("relations", a);
          check(
            typeof b === "string" &&
              Object.hasOwn(db.relations.get(a)!.fields, b),
            "edge field",
          );
          expression(c);
          break;
        case "move":
          arity(2);
          side(a);
          ref("places", b);
          break;
        case "spawn":
          arity(1);
          ref("kinds", a);
          break;
        case "remove":
          arity(1);
          side(a);
          break;
        case "emit":
          arity(2);
          ref("events", a);
          check(Number.isInteger(b) && b > 0 && b <= 1000000, "positive delay");
          break;
        default:
          check(false, "unknown effect " + String(op));
      }
    }
  }
  expression(rule.when);
  if ("score" in rule) expression(rule.score);
  block(rule.effects);
}
