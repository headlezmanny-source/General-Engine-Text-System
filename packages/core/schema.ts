import { z } from "zod";
z.config({ jitless: true });
export const ENGINE = "0.1.0-rc.1";
export const MAX = 10000,
  PACKAGE_BYTES = 262144,
  SAVE_BYTES = 16777216;
export class Fault extends Error {
  code: string;
  constructor(code: string, detail: string) {
    super(code + " · " + detail);
    this.code = code;
  }
}
export function check(
  ok: unknown,
  detail: string,
  code = "INVALID",
): asserts ok {
  if (!ok) throw new Fault(code, detail);
}
export function decode(raw: string, limit: number): any {
  check(
    typeof raw === "string" &&
      raw.length <= limit &&
      new TextEncoder().encode(raw).length <= limit,
    "byte limit",
    "LIMIT",
  );
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    throw new Fault("JSON", "invalid syntax");
  }
  let nodes = 0;
  function visit(x: any, d: number) {
    check(
      ++nodes <=
        (limit === PACKAGE_BYTES
          ? 30000
          : limit === 67108864
            ? 2200000
            : limit === 1048576
              ? 90000
              : 1500000) && d <= 16,
      "tree size/depth",
      "LIMIT",
    );
    if (x && typeof x === "object") {
      for (const k of Object.keys(x)) {
        check(
          !Object.hasOwn(Object.prototype, k) && k !== "prototype",
          "unsafe key " + k.slice(0, 48),
        );
        visit(x[k], d + 1);
      }
    }
  }
  visit(obj, 0);
  return obj;
}
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const e = result.error.issues[0];
    throw new Fault("SCHEMA", e.path.join(".") + " " + e.message.slice(0, 160));
  }
  return result.data;
}
const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/);
const text = z.string().min(1).max(240);
const num = z.int().min(-1e12).max(1e12),
  time = z.int().min(0).max(1e13),
  delay = z.int().min(1).max(100000);
const attrs = z.record(id, num);
const term = z.union([num, id]);
const conditions = z
  .array(z.tuple([id, z.enum(["eq", "gt", "lt", "ge", "le"]), term]))
  .max(12);
const effects = z
  .array(z.tuple([id, z.enum(["set", "add", "clamp"]), term]))
  .max(16);
const action = z.strictObject({
  id,
  label: text,
  peers: z.int().min(0).max(MAX).optional(),
  at: z.array(id).max(64),
  to: id.optional(),
  when: conditions,
  cost: attrs,
  duration: delay,
  cooldown: z.int().min(0).max(100000),
  effects,
  base: z.int().min(-100000).max(100000),
  weights: z.record(id, z.int().min(-100).max(100)),
  text,
});
const group = z.strictObject({
  id,
  count: delay.max(MAX),
  at: id,
  values: attrs,
  controller: z.enum(["utility", "manual", "passive"]),
  actions: z.array(id).max(32),
});
export const GameSchema = z.strictObject({
  schema: z.literal(1),
  manifest: z.strictObject({ id, version: text, title: text, intro: text }),
  day: delay,
  idle: delay,
  spread: delay,
  attributes: z
    .array(
      z.strictObject({
        id,
        scope: z.enum(["self", "world"]),
        type: z.enum(["int", "flag"]),
        min: num,
        max: num,
      }),
    )
    .max(40),
  world: attrs,
  locations: z
    .array(z.strictObject({ id, label: text, edges: z.array(id).max(64) }))
    .min(1)
    .max(64),
  groups: z.array(group).max(32),
  actions: z.array(action).max(32),
  rules: z
    .array(
      z.strictObject({
        id,
        on: z.union([id, z.literal("*")]),
        when: conditions,
        effects,
      }),
    )
    .max(16),
});
export type Game = z.infer<typeof GameSchema>;
export type Action = Game["actions"][number];
export type Group = Game["groups"][number];
export type Values = Record<string, number>;
const eid = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}:[1-9][0-9]{0,4}$/);
const event = z.strictObject({
  at: time,
  priority: z.union([z.literal(0), z.literal(1)]),
  seq: time.positive(),
  actor: eid,
  action: id.nullable(),
  parent: time,
});
export type Job = z.infer<typeof event>;
const entity = z.strictObject({
  id: eid,
  at: id,
  values: attrs,
  ready: z.record(id, time),
});
export type Entity = z.infer<typeof entity>;
export const SaveSchema = z.strictObject({
  schema: z.literal(1),
  engine: z.literal(ENGINE),
  mode: z.literal("exact"),
  game: id,
  version: text,
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  seed: z.uint32(),
  rng: z.uint32(),
  clock: time,
  seq: time,
  events: time,
  counts: z.record(id, time),
  world: attrs,
  entities: z.array(entity).max(MAX),
  queue: z.array(event).max(MAX),
});
export type Save = z.infer<typeof SaveSchema>;
export function canonical(v: any): string {
  if (!v || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  return (
    "{" +
    Object.keys(v)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonical(v[k]))
      .join(",") +
    "}"
  );
}
export async function digest(v: unknown) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical(v)),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export function unique<T extends { id: string }>(a: T[]) {
  const m = new Map<string, T>();
  for (const item of a) {
    check(
      !m.has(item.id) &&
        !Object.hasOwn(Object.prototype, item.id) &&
        item.id !== "prototype",
      "duplicate/reserved " + item.id,
    );
    m.set(item.id, item);
  }
  return m;
}
export function values(g: Game, scope: "world" | "self", obj: Values) {
  const defs = g.attributes.filter((d) => d.scope === scope);
  check(Object.keys(obj).length === defs.length, scope + " attribute set");
  for (const d of defs)
    check(
      Object.hasOwn(obj, d.id) && obj[d.id] >= d.min && obj[d.id] <= d.max,
      "bounds " + d.id,
    );
}
export function validate(g: Game) {
  const defs = unique(g.attributes),
    locs = unique(g.locations),
    acts = unique(g.actions);
  unique(g.groups);
  unique(g.rules);
  for (const d of defs.values())
    check(
      d.min <= d.max && (d.type === "int" || (d.min === 0 && d.max === 1)),
      "range " + d.id,
    );
  values(g, "world", g.world);
  function refs(keys: string[], table: Map<string, unknown>) {
    check(new Set(keys).size === keys.length, "duplicate reference");
    for (const k of keys) check(table.has(k), "unknown " + k);
  }
  let total = 0,
    saveBudget = 100000,
    nodeBudget = 10000;
  for (const l of g.locations) refs(l.edges, locs);
  for (const p of g.groups) {
    // Reserve space for every possible pending action and cooldown.
    const fields = [...Object.keys(p.values), ...p.actions];
    saveBudget +=
      p.count * (480 + fields.reduce((n, k) => n + k.length + 19, 0));
    nodeBudget += p.count * (15 + fields.length);
    total += p.count;
    refs([p.at], locs);
    refs(p.actions, acts);
    values(g, "self", p.values);
  }
  check(total <= MAX, "population", "LIMIT");
  check(
    saveBudget < SAVE_BYTES && nodeBudget < 1500000,
    "save capacity",
    "LIMIT",
  );
  for (const a of g.actions) {
    refs(a.at, locs);
    if (a.to) refs([a.to], locs);
    refs(Object.keys(a.cost), defs);
    refs(Object.keys(a.weights), defs);
    for (const n of Object.values(a.cost)) check(n >= 0, "negative cost");
    for (const tag of a.text.matchAll(/\{([^{}]+)\}/g))
      check(
        ["actor", "place"].includes(tag[1]) || defs.has(tag[1]),
        "template " + tag[1],
      );
  }
  for (const r of g.rules) if (r.on !== "*") refs([r.on], acts);
  for (const a of [...g.actions, ...g.rules]) {
    for (const [k, , v] of [...a.when, ...a.effects]) {
      refs([k], defs);
      if (typeof v === "string") refs([v], defs);
    }
  }
  return g;
}
export function readPackage(raw: string) {
  return validate(parse(GameSchema, decode(raw, PACKAGE_BYTES)));
}
export function migrate(input: any): unknown {
  if (input?.schema === 0 && input.mode === undefined)
    return { ...input, schema: 1, mode: "exact" };
  check(input?.schema === 1, "unsupported save schema", "VERSION");
  return input;
}
