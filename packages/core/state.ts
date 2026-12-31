import { z } from "zod";
import { Job2, tick } from "./agenda.ts";
import { integer, type Catalog, type Bag, VERSION } from "./modules.ts";
import { check } from "./schema.ts";
const key = z.string().min(1).max(49),
  qty = z.int().min(1).max(1000000);
const values = z.record(key, z.int().min(-1e9).max(1e9));
const Stack = z.strictObject({ n: qty, serial: tick, worn: z.boolean() });
const Entity = z.strictObject({
  id: tick.positive(),
  kind: key,
  place: key,
  values,
  bag: z.record(key, Stack),
  ready: z.record(key, tick),
  last: z.string().max(49),
  failed: z.string().max(49),
  goal: z
    .strictObject({
      name: key,
      until: tick,
      bonus: z.int().min(0).max(1000000),
    })
    .nullable(),
});
const Edge = z.strictObject({
  type: key,
  a: tick.positive(),
  b: tick.positive(),
  values,
});
export const Save2 = z.strictObject({
  schema: z.literal(2),
  engine: z.literal(VERSION),
  mode: z.literal("exact"),
  game: key,
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  modules: z.record(key, z.string().max(128)),
  seed: z.uint32(),
  rng: z.uint32(),
  clock: tick,
  seq: tick,
  events: tick,
  entitySeq: tick,
  itemSeq: tick,
  world: values,
  locations: z.record(key, values),
  counts: z.record(key, tick),
  failures: tick,
  born: tick,
  removed: tick,
  entities: z.array(Entity).max(10000),
  edges: z.array(Edge).max(50000),
  queue: z.array(Job2).max(20000),
});
export type Row = z.infer<typeof Entity>;
export type State = z.infer<typeof Save2>;
type EdgeData = z.infer<typeof Edge>;
export function sameKeys(a: Bag, b: Bag) {
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => Object.hasOwn(b, k))
  );
}
export class Relations {
  #db: Catalog;
  #max: number;
  #edges = new Map<string, EdgeData>();
  #adj = new Map<number, Set<string>>();
  constructor(db: Catalog, max: number) {
    this.#db = db;
    this.#max = max;
  }
  get size() {
    return this.#edges.size;
  }
  #key(t: string, a: number, b: number) {
    const r = this.#db.relations.get(t);
    check(r && a !== b, "relation endpoints " + t);
    return !r.directed && a > b ? t + ":" + b + ":" + a : t + ":" + a + ":" + b;
  }
  get(t: string, a: number, b: number) {
    return this.#edges.get(this.#key(t, a, b));
  }
  neighbors(id: number) {
    return [...(this.#adj.get(id) ?? [])]
      .sort()
      .map((k) => this.#edges.get(k)!);
  }
  insert(t: string, a: number, b: number, attrs?: Bag) {
    const k = this.#key(t, a, b),
      r = this.#db.relations.get(t)!;
    check(this.size < this.#max, "edge capacity", "LIMIT");
    check(
      !this.#edges.has(k) && (!attrs || sameKeys(attrs, r.fields)),
      "edge integrity " + k,
    );
    if (!r.directed && a > b) [a, b] = [b, a];
    for (const v of [a, b]) {
      const edges = this.#adj.get(v);
      check(!edges || edges.size < 256, "degree capacity", "LIMIT");
      if (!r.directed || v === a) {
        let degree = 0;
        if (edges)
          for (const s of edges) {
            const e = this.#edges.get(s)!;
            if (e.type === t && (!r.directed || e.a === v)) degree++;
          }
        check(degree < r.limit, "relation cardinality " + t);
      }
    }
    this.#edges.set(k, { type: t, a, b, values: attrs ?? { ...r.fields } });
    for (const v of [a, b]) {
      let edges = this.#adj.get(v);
      if (!edges) this.#adj.set(v, (edges = new Set()));
      edges.add(k);
    }
  }
  drop(e: EdgeData) {
    const k = this.#key(e.type, e.a, e.b);
    this.#edges.delete(k);
    for (const v of [e.a, e.b]) {
      const edges = this.#adj.get(v)!;
      edges.delete(k);
      if (!edges.size) this.#adj.delete(v);
    }
  }
  clear(id: number) {
    for (const e of this.neighbors(id)) this.drop(e);
  }
  snapshot() {
    return [...this.#edges.keys()].sort().map((k) => this.#edges.get(k)!);
  }
}
// Flat containers. A unique definition may occur once per owner, with one globally unique serial.
export function validateBag(db: Catalog, e: Row) {
  const kind = db.kinds.get(e.kind)!,
    used = new Set<string>();
  let n = 0;
  check(Object.keys(e.bag).length <= 16, "container type limit");
  for (const name of Object.keys(e.bag)) {
    const x = e.bag[name],
      d = db.items.get(name);
    check(
      d &&
        x.n > 0 &&
        (d.unique ? x.n === 1 && x.serial > 0 : x.serial === 0 && !x.worn),
      "invalid stack " + name,
    );
    n += x.n;
    if (x.worn) {
      check(
        d.slot && kind.slots.includes(d.slot) && !used.has(d.slot),
        "equipment slot " + name,
      );
      used.add(d.slot);
    }
  }
  check(n <= kind.capacity, "container capacity");
}
// Write-ahead undo entries keep touched state local. No user callbacks.
export class Journal {
  undo: (() => void)[] = [];
  changes: string[] = [];
  trace: boolean;
  constructor(trace: boolean) {
    this.trace = trace;
  }
  note(s: string) {
    if (this.trace && this.changes.length < 48) this.changes.push(s);
  }
  rollback() {
    for (let i = this.undo.length - 1; i >= 0; i--) this.undo[i]();
  }
  write(b: Bag, k: string, v: number, path: string) {
    const old = b[k];
    check(Object.hasOwn(b, k), "missing " + path);
    b[k] = integer(v);
    this.undo.push(() => {
      b[k] = old;
    });
    if (this.trace) this.note(path + " " + old + "→" + v);
  }
  stack(
    db: Catalog,
    e: Row,
    k: string,
    delta: number,
    serial = 0,
    worn = false,
  ) {
    const old = e.bag[k],
      n = (old?.n ?? 0) + delta;
    check(n >= 0 && (!old?.worn || !delta), "missing or equipped " + k);
    this.undo.push(() => {
      if (old) e.bag[k] = old;
      else delete e.bag[k];
    });
    if (n) e.bag[k] = { n, serial: old?.serial ?? serial, worn };
    else delete e.bag[k];
    validateBag(db, e);
    if (this.trace)
      this.note(
        e.id +
          "." +
          k +
          " " +
          (old?.n ?? 0) +
          "→" +
          n +
          (worn ? " equipped" : ""),
      );
  }
}
