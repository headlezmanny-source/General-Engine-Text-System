import { z } from "zod";
import { check, decode, parse, unique, Fault } from "./schema.ts";
import {
  Bundle,
  ModuleSchema,
  CONTENT_LIMIT,
  readBundle,
  context,
  profiles,
  type Bag,
} from "./modules.ts";
import { Save2 } from "./state.ts";
import { next } from "./queue.ts";
export const ANIMA = "0.3.0-rc.1";
const id = ModuleSchema.shape.id,
  ref = ModuleSchema.shape.kinds.unwrap().element.shape.place,
  text = z.string().min(1).max(128),
  int = z.int().min(-1e9).max(1e9),
  positive = z.int().min(1).max(1e6);
const value = z.union([int, z.boolean(), text, z.array(id).max(12)]);
const values = z.record(ref, value);
const guard = z.strictObject({
  field: ref,
  op: z.enum(["eq", "ne", "ge", "le"]),
  value: z.union([text, int, z.boolean()]),
});
const rules = z.array(guard).max(16);
const attr = z.strictObject({
  id,
  kind: ref,
  label: text,
  description: z.string().max(512).optional(),
  type: z.enum(["int", "boolean", "enum", "text", "ref", "tags"]),
  default: value,
  min: int.optional(),
  max: int.optional(),
  options: z.array(text).min(1).max(32).optional(),
  slot: id.optional(),
  visible: z.boolean().default(true),
  create: z.boolean().default(false),
  showIf: guard.optional(),
  cost: positive.optional(),
});
const link = z.strictObject({ type: ref, to: ref });
const kit = z.strictObject({
  kind: ref,
  place: ref.optional(),
  values: values.optional(),
  stock: z.record(ref, positive).optional(),
  equip: z.array(ref).max(8).optional(),
  links: z.array(link).max(16).optional(),
  after: ref.optional(),
  allow: z.array(ref).max(24).optional(),
  autonomy: z.boolean().optional(),
});
const profile = kit.extend({ id });
const person = kit.extend({
  id,
  name: text,
  bio: z.string().max(2048).optional(),
  profile: ref.optional(),
});
const weight = <T extends z.ZodType>(x: T) =>
  z
    .array(z.tuple([x, positive]))
    .min(1)
    .max(32);
const preset = z.strictObject({
  id,
  kind: ref,
  names: weight(text),
  profiles: weight(ref).optional(),
  places: weight(ref).optional(),
  ranges: z.record(ref, z.tuple([int, int])).default({}),
  pools: z.record(ref, weight(value)).default({}),
  require: rules.default([]),
  tries: z.int().min(1).max(16).default(4),
});
const batch = z.strictObject({
  id,
  preset: ref,
  count: z.int().min(1).max(10000),
});
const action = ModuleSchema.shape.actions.unwrap().element;
const interaction = action.extend({
  actor: ref,
  target: ref,
  response: action.shape.when.unwrap(),
  decline: action.shape.effects.default([]),
  costs: action.shape.effects.default([]),
  visible: action.shape.when.optional(),
});
const cap = z.enum([
  "attributes",
  "population",
  "actions",
  "interactions",
  "events",
  "state",
  "definitions",
]);
const list = <T extends z.ZodType>(x: T) => z.array(x).max(512).default([]);
export const Module3 = ModuleSchema.extend({
  api: z.literal(1),
  capabilities: z.array(cap).max(7),
  budget: z.int().min(1).max(2048),
  attributes: list(attr),
  profiles: list(profile),
  people: list(person),
  generators: list(preset),
  batches: list(batch),
  grants: list(z.strictObject({ kind: ref, action: ref })),
  interactions: list(interaction),
});
const creator = z.strictObject({
  kind: ref,
  name: text,
  budget: int.nonnegative().default(0),
  backgrounds: z.array(ref).max(16).default([]),
  require: rules.default([]),
  after: ref.optional(),
});
const entry = z.strictObject({
  mode: z.enum(["observer", "fixed", "possess", "party", "create"]),
  initial: z.array(ref).max(8).default([]),
  eligible: z.array(ref).max(32).default([]),
  limit: z.int().min(1).max(8).default(1),
  successor: ref.optional(),
  onLoss: z.enum(["observe", "end"]).default("observe"),
  creator: creator.optional(),
});
export const Bundle3 = Bundle.extend({
  schema: z.literal(3),
  modules: z.array(Module3).min(1).max(128),
  entry,
  warmup: z.int().min(0).max(10000).default(0),
  require: z.record(id, int).default({}),
});
export const Answers = z.strictObject({
  name: text.optional(),
  background: ref.optional(),
  values: values.optional(),
});
export const Session = z.strictObject({
  generator: z.literal(1),
  answers: Answers,
  party: z.array(z.int().positive()).max(8),
  ended: z.boolean(),
  turns: z.record(
    z.string().regex(/^[1-9][0-9]{0,11}$/),
    z.int().min(0).max(1e12),
  ),
});
export const Save3 = Save2.extend({
  schema: z.literal(3),
  engine: z.literal(ANIMA),
  session: Session,
});
export type Answer = z.infer<typeof Answers>;
type Field = z.infer<typeof attr>;
type Value = z.infer<typeof value>;
type Kit = z.infer<typeof kit>;
type Mod = z.infer<typeof Module3>;
export type Identity = {
  key: string;
  name: string;
  bio?: string;
  kind: string;
  profile?: string;
  properties: Record<string, Value>;
};
type Plan = Identity & { kit: Kit; projected: Bag };
function project(f: Field, v: Value) {
  const n =
    f.type === "int" && typeof v === "number"
      ? v
      : f.type === "enum" && typeof v === "string"
        ? f.options?.indexOf(v)
        : f.type === "boolean" && typeof v === "boolean"
          ? Number(v)
          : undefined;
  const ok =
    f.type === "tags"
      ? Array.isArray(v) && new Set(v).size === v.length
      : f.type === "ref"
        ? typeof v === "string" && ref.safeParse(v).success
        : f.type === "text"
          ? typeof v === "string" &&
            v.length <= (f.max ?? 128) &&
            v.length >= (f.min ?? 1)
          : n !== undefined &&
            (f.type !== "enum" || n >= 0) &&
            n >= (f.min ?? -1e9) &&
            n <= (f.max ?? 1e9);
  check(ok, "invalid " + f.kind + " / " + f.id);
  return n;
}
export function matches(g: z.infer<typeof guard>, v: Record<string, Value>) {
  const a = v[g.field],
    b = g.value;
  if (g.op === "eq" || g.op === "ne") return g.op === "eq" ? a === b : a !== b;
  check(
    typeof a === "number" && typeof b === "number",
    "numeric guard " + g.field,
  );
  return g.op === "ge" ? a >= b : a <= b;
}
function pick<T>(pool: [T, number][], rng: () => number) {
  let r = Math.floor((rng() * pool.reduce((a, x) => a + x[1], 0)) / 4294967296);
  for (const [v, n] of pool) if ((r -= n) < 0) return v;
  throw new Fault("INVALID", "empty pool");
}
function stream(seed: number, key: string) {
  let s = seed;
  for (let i = 0; i < key.length; i++)
    s = Math.imul(s ^ key.charCodeAt(i), 16777619) >>> 0;
  return () => (s = next(s));
}
function ordered(mods: Mod[]) {
  const all = unique(mods),
    seen = new Set<string>(),
    out = new Map<string, Mod>();
  function visit(k: string) {
    if (out.has(k)) return;
    check(!seen.has(k), "cyclic dependency " + k);
    seen.add(k);
    const m = all.get(k)!;
    for (const d of Object.keys(m.needs).sort()) {
      check(
        all.get(d)?.version === m.needs[d],
        k + " needs " + d + "@" + m.needs[d],
      );
      visit(d);
    }
    out.set(k, m);
  }
  for (const k of [...all.keys()].sort()) visit(k);
  return [...out.values()];
}
const tables = {
  attributes: "attributes",
  people: "population",
  profiles: "population",
  generators: "population",
  batches: "population",
  actions: "actions",
  grants: "actions",
  interactions: "interactions",
  events: "events",
  world: "state",
  places: "definitions",
  kinds: "definitions",
  items: "definitions",
  relations: "definitions",
  components: "definitions",
} as const;
export function compile(raw: string) {
  const data = parse(Bundle3, decode(raw, CONTENT_LIMIT));
  data.modules = ordered(data.modules);
  const { entry: e } = data,
    form = e.creator,
    limits = profiles[data.profile];
  check(data.modules.length <= limits.modules, "module budget", "LIMIT");
  const names = new Set<string>();
  const fields = new Map<string, Map<string, Field>>(),
    templates = new Map<string, Kit>(),
    people = new Map<string, z.infer<typeof person>>(),
    presets = new Map<string, z.infer<typeof preset>>(),
    batches = new Map<string, z.infer<typeof batch>>(),
    grants = new Map<string, string[]>(),
    bounds = new Map<string, Map<string, Field>>();
  const usage: Record<string, number> = {};
  let total = 0;
  const plain = data.modules.map((m) => {
    let used = 0;
    for (const t of Object.keys(tables) as (keyof typeof tables)[]) {
      const count = Object.keys(m[t]).length;
      check(
        !count || m.capabilities.includes(tables[t]),
        m.id + " / undeclared capability " + tables[t],
      );
      used += count;
    }
    check(
      used <= m.budget && (total += used) <= limits.definitions,
      m.id + " definition budget",
      "LIMIT",
    );
    usage[m.id] = used;
    const p = Object.fromEntries(
      Object.keys(ModuleSchema.shape).map((k) => [k, m[k as keyof Mod]]),
    ) as z.infer<typeof ModuleSchema>;
    // Copy only the mutable catalog. The source stays canonical for identity.
    return structuredClone(p);
  });
  const kinds = new Map(
    plain.flatMap((m) => m.kinds.map((k) => [m.id + "." + k.id, k] as const)),
  );
  function get<T>(map: Map<string, T>, key: string) {
    const x = map.get(key);
    check(x, "unknown " + key, "REFERENCE");
    return x;
  }
  function put<T>(map: Map<string, T>, key: string, x: T) {
    check(!map.has(key), "duplicate " + key);
    map.set(key, x);
  }
  function dep(m: Mod, key: string) {
    const ns = key.split(".")[0];
    check(
      ns === m.id || Object.hasOwn(m.needs, ns),
      m.id + " undeclared dependency " + ns,
    );
  }
  for (const k of kinds.keys()) {
    fields.set(k, new Map());
    bounds.set(k, new Map());
  }
  for (const [i, m] of data.modules.entries()) {
    const q = (x: { id: string }) => m.id + "." + x.id;
    for (const f of m.attributes)
      context(q(f), () => {
        check(!names.has(q(f)), "duplicate attribute " + q(f));
        names.add(q(f));
        dep(m, f.kind);
        const k = get(kinds, f.kind),
          fs = get(fields, f.kind);
        check(fs.size < 32, "attribute limit", "LIMIT");
        if (f.type === "enum")
          check(
            f.options && new Set(f.options).size === f.options.length,
            "enum options",
          );
        else check(!f.options, "options require enum");
        if (f.type === "int" || f.type === "text")
          check((f.min ?? -1e9) <= (f.max ?? 1e9), "field range");
        else
          check(
            f.min === undefined && f.max === undefined,
            "bounds require integer or text",
          );
        const n = project(f, f.default);
        if (f.slot) {
          check(
            n !== undefined &&
              !Object.hasOwn(k.fields, f.slot) &&
              !Object.hasOwn(Object.prototype, f.slot) &&
              f.slot !== "prototype",
            "slot conflict " + f.slot,
          );
          k.fields[f.slot] = n;
          get(bounds, f.kind).set(f.slot, f);
        }
        if (f.cost)
          check(
            f.create && f.type === "int" && f.min !== undefined,
            "cost requires minimum",
          );
        if (f.showIf) {
          dep(m, f.showIf.field);
          const first = get(fs, f.showIf.field);
          check(f.create && first.create, "visibility dependency");
          check(
            first.type === "int" || ["eq", "ne"].includes(f.showIf.op),
            "visibility type",
          );
          project(first, f.showIf.value);
        }
        put(fs, q(f), f);
      });
    for (const x of m.profiles) put(templates, q(x), x);
    for (const x of m.people) put(people, q(x), x);
    for (const x of m.generators) put(presets, q(x), x);
    for (const x of m.batches) put(batches, q(x), x);
    const bind = (kind: string, a: string) => {
      dep(m, kind);
      dep(m, a);
      get(kinds, kind);
      const xs = grants.get(kind) ?? [];
      check(xs.length < 24, "grant limit");
      xs.push(a);
      grants.set(kind, xs);
    };
    for (const g of m.grants) bind(g.kind, g.action);
    for (const x of m.interactions) {
      const { actor, response, decline, costs, visible, ...a } = x;
      bind(actor, q(x));
      plain[i].actions.push({
        ...a,
        when: visible === undefined ? a.when : ["and", visible, a.when],
        effects: [
          ["let", "response", response],
          ...costs,
          ["if", "local.response", a.effects],
          ["if", ["not", "local.response"], decline],
        ],
      });
    }
  }
  const shared = new Map<string, string>();
  for (const m of data.modules)
    for (const k of Object.keys(m.world)) shared.set(k, m.id);
  for (const [i, m] of plain.entries()) {
    const visit = (x: unknown) => {
      if (Array.isArray(x)) x.forEach(visit);
      else if (typeof x === "string" && x.startsWith("world.")) {
        const owner = shared.get(x.slice(6));
        if (owner) dep(data.modules[i], owner + ".world");
      }
    };
    for (const a of [...m.actions, ...m.events])
      visit([a.when, "score" in a ? a.score : 0, a.effects]);
  }
  const def = readBundle(
    JSON.stringify({
      schema: 2,
      id: data.id,
      day: data.day,
      spread: data.spread,
      idle: data.idle,
      profile: data.profile,
      modules: plain,
    }),
    grants,
  );
  const db = def.db;
  // A bound rule may use another module's projected field only by contract.
  const owners = new Map<Field, string>();
  for (const m of data.modules)
    for (const f of m.attributes) owners.set(f, m.id);
  const registry = unique(data.modules);
  for (const [kind, k] of db.kinds)
    for (const name of k.actions) {
      const rule = db.actions.get(name)!,
        module = registry.get(name.split(".")[0])!;
      const visit = (x: unknown) => {
        if (Array.isArray(x)) x.forEach(visit);
        else if (typeof x === "string" && /^(actor|target)\./.test(x)) {
          const [side, slot] = x.split(".");
          const f = bounds
            .get(side === "actor" ? kind : rule.target!)
            ?.get(slot);
          if (f) dep(module, owners.get(f) + "." + f.id);
        }
      };
      visit([rule.when, rule.score, rule.effects]);
    }
  function validateValues(kind: string, vs: Record<string, Value>, m?: Mod) {
    for (const [key, v] of Object.entries(vs)) {
      if (m) dep(m, key);
      const f = get(get(fields, kind), key);
      project(f, v);
      if (f.type === "ref") {
        if (m) dep(m, v as string);
        get(people, v as string);
      }
    }
  }
  function validateKit(x: Kit, m?: Mod) {
    const k = get(db.kinds, x.kind);
    check(
      x.autonomy === undefined || k.control !== "passive",
      "passive autonomy",
    );
    if (x.allow)
      check(new Set(x.allow).size === x.allow.length, "duplicate allow");
    if (m) dep(m, x.kind);
    validateValues(x.kind, x.values ?? {}, m);
    const verify = <T>(map: Map<string, T>, key: string) => {
      if (m) dep(m, key);
      get(map, key);
    };
    if (x.place) verify(db.places, x.place);
    if (x.after) verify(db.events, x.after);
    for (const key of [...Object.keys(x.stock ?? {}), ...(x.equip ?? [])])
      verify(db.items, key);
    for (const a of x.allow ?? []) {
      verify(db.actions, a);
      check(k.actions.includes(a), "unbound " + a);
    }
    for (const l of x.links ?? []) {
      verify(db.relations, l.type);
      verify(people, l.to);
    }
  }
  function validateRules(kind: string, gs: z.infer<typeof rules>, m?: Mod) {
    for (const g of gs) {
      if (m) dep(m, g.field);
      const f = get(get(fields, kind), g.field);
      project(f, g.value);
      check(f.type === "int" || ["eq", "ne"].includes(g.op), "guard type");
    }
  }
  function background(kind: string, key: string) {
    const p = get(templates, key);
    check(p.kind === kind, "profile kind " + key);
    return p;
  }
  let population =
    [...kinds.values()].reduce((n, k) => n + k.initial, 0) +
    people.size +
    Number(!!form);
  for (const m of data.modules) {
    for (const f of m.attributes)
      validateValues(f.kind, { [m.id + "." + f.id]: f.default }, m);
    for (const x of [...m.people, ...m.profiles])
      context(m.id + "." + x.id, () => validateKit(x, m));
    for (const p of m.people)
      if (p.profile) {
        dep(m, p.profile);
        background(p.kind, p.profile);
      }
    for (const g of m.generators)
      context(m.id + "." + g.id, () => {
        dep(m, g.kind);
        get(kinds, g.kind);
        for (const [k] of g.profiles ?? []) {
          dep(m, k);
          background(g.kind, k);
        }
        for (const [k] of g.places ?? []) {
          dep(m, k);
          get(db.places, k);
        }
        for (const [k, [lo, hi]] of Object.entries(g.ranges)) {
          check(
            lo <= hi && !Object.hasOwn(g.pools, k),
            "conflicting range " + k,
          );
          for (const v of [lo, hi]) validateValues(g.kind, { [k]: v }, m);
        }
        for (const [k, pool] of Object.entries(g.pools))
          for (const [v] of pool) validateValues(g.kind, { [k]: v }, m);
        validateRules(g.kind, g.require, m);
      });
    for (const b of m.batches) {
      dep(m, b.preset);
      get(presets, b.preset);
      population += b.count;
    }
  }
  check(population <= limits.population, "population budget", "LIMIT");
  for (const [k, v] of Object.entries(data.require))
    check(def.world[k] === v, "scenario condition " + k);
  check(!!form === (e.mode === "create"), "creator permission");
  if (form) {
    check(get(kinds, form.kind).control !== "passive", "passive creator");
    validateRules(form.kind, form.require);
    for (const k of form.backgrounds) background(form.kind, k);
    if (form.after) get(db.events, form.after);
  }
  for (const k of e.eligible)
    check(get(kinds, k).control !== "passive", "passive possession");
  for (const key of [...e.initial, ...(e.successor ? [e.successor] : [])])
    check(
      get(kinds, get(people, key).kind).control !== "passive",
      "passive entry",
    );
  check(
    e.mode === "fixed"
      ? e.initial.length === 1
      : e.mode === "party"
        ? e.initial.length <= e.limit
        : e.mode === "possess"
          ? e.initial.length <= 1
          : !e.initial.length,
    "entry count",
  );
  check(new Set(e.initial).size === e.initial.length, "duplicate controller");
  if (e.mode === "possess" || e.mode === "party")
    for (const k of e.initial)
      check(e.eligible.includes(get(people, k).kind), "initial permission");
  if (e.successor)
    check(
      e.mode !== "observer" &&
        (!(e.mode === "party" || e.mode === "possess") ||
          e.eligible.includes(get(people, e.successor).kind)),
      "successor permission",
    );
  const spec = form
    ? {
        ...form,
        fields: [...get(fields, form.kind)]
          .filter(([, f]) => f.create)
          .map(([key, f]) => ({ ...f, key })),
      }
    : null;
  function roster(seed: number, answers: Answer) {
    const plans: Plan[] = [];
    function make(
      key: string,
      name: string,
      kit: Kit,
      profile?: string,
      bio?: string,
    ) {
      const p = profile ? background(kit.kind, profile) : undefined;
      const merged = {
        ...p,
        ...kit,
        stock: { ...p?.stock, ...kit.stock },
        links: [...(p?.links ?? []), ...(kit.links ?? [])],
      };
      const properties: Record<string, Value> = {},
        projected: Bag = {};
      for (const [k, f] of get(fields, kit.kind)) {
        const v = kit.values?.[k] ?? p?.values?.[k] ?? f.default;
        properties[k] = v;
        const n = project(f, v);
        if (f.slot) projected[f.slot] = n!;
      }
      return {
        key,
        name,
        kind: kit.kind,
        bio,
        profile,
        properties,
        projected,
        kit: merged,
      };
    }
    const satisfies = (p: Plan, gs: z.infer<typeof rules>) =>
      gs.every((g) => matches(g, p.properties));
    for (const [k, x] of people)
      plans.push(make(k, x.name, x, x.profile, x.bio));
    for (const [key, b] of batches) {
      const g = get(presets, b.preset);
      for (let i = 1; i <= b.count; i++) {
        const k = key + "#" + i,
          r = stream(seed, k);
        let accepted = false;
        for (let a = 0; a < g.tries; a++) {
          const vs: Record<string, Value> = {};
          for (const field of Object.keys(g.ranges).sort()) {
            const [lo, hi] = g.ranges[field];
            vs[field] = lo + Math.floor((r() * (hi - lo + 1)) / 4294967296);
          }
          for (const field of Object.keys(g.pools).sort())
            vs[field] = pick(g.pools[field], r);
          const x = make(
            k,
            pick(g.names, r),
            {
              kind: g.kind,
              values: vs,
              ...(g.places ? { place: pick(g.places, r) } : {}),
            },
            g.profiles ? pick(g.profiles, r) : undefined,
          );
          if (satisfies(x, g.require)) {
            plans.push(x);
            accepted = true;
            break;
          }
        }
        check(accepted, k + " unsatisfiable after " + g.tries + " attempts");
      }
    }
    if (spec) {
      const { kind } = spec,
        bg = answers.background ?? spec.backgrounds[0];
      check(!bg || spec.backgrounds.includes(bg), "illegal background");
      const inputs = answers.values ?? {},
        vs: Record<string, Value> = {};
      let cost = 0;
      for (const f of spec.fields) {
        if (
          f.showIf &&
          (!Object.hasOwn(vs, f.showIf.field) || !matches(f.showIf, vs))
        )
          continue;
        const v = inputs[f.key] ?? f.default;
        project(f, v);
        vs[f.key] = v;
        if (f.cost) {
          cost += ((v as number) - f.min!) * f.cost;
          check(Number.isSafeInteger(cost), "point budget overflow");
        }
      }
      check(
        Object.keys(inputs).every((k) => Object.hasOwn(vs, k)),
        "hidden or unavailable input",
      );
      check(cost <= spec.budget, "point budget " + cost + " / " + spec.budget);
      validateValues(kind, vs);
      const x = make(
        "$entry",
        answers.name ?? spec.name,
        { kind, values: vs, ...(spec.after ? { after: spec.after } : {}) },
        bg,
      );
      check(satisfies(x, spec.require), "creation constraint");
      plans.push(x);
    } else check(!Object.keys(answers).length, "creation disabled");
    return plans;
  }
  return { data, def, spec, roster, usage, bounds, fields };
}
export type Nexus = ReturnType<typeof compile>;
export function bound(n: Nexus, kind: string, slot: string, value: number) {
  const f = n.bounds.get(kind)?.get(slot);
  if (!f) return;
  check(
    f.type === "int"
      ? value >= (f.min ?? -1e9) && value <= (f.max ?? 1e9)
      : value >= 0 && value < (f.type === "boolean" ? 2 : f.options!.length),
    "attribute bounds " + slot,
  );
}
