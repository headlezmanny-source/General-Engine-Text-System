import {
  ANIMA,
  Answers,
  Session,
  compile,
  bound,
  type Nexus,
  type Identity,
  type Answer,
} from "./nexus.ts";
type PlayerSession = ReturnType<typeof Session.parse>;
type Birth = ReturnType<Nexus["roster"]>[number];
import { check, Fault, digest, canonical, decode, parse } from "./schema.ts";
import { next } from "./queue.ts";
import { Agenda, type Job } from "./agenda.ts";
import {
  readBundle,
  integer,
  VERSION,
  type Action2,
  type Bag,
} from "./modules.ts";
import {
  Journal,
  Relations,
  validateBag,
  Save2,
  sameKeys,
  type Row,
  type State,
} from "./state.ts";

type Definition = ReturnType<typeof readBundle>;
type Context = { actor?: Row; target?: Row; local: Bag };
type Entry = {
  time: number;
  id: number;
  parent: number;
  kind: string;
  name: string;
  actor: number;
  target: number;
  changes: string[];
  detail: string;
};
type Pending = { name: string; owner: number; delay: number };
type Offer = {
  action: string;
  target: number;
  score: number;
  priority: number;
  duration: number;
  label: string;
};
const ceiling = 1e12 - 10000000;
export const SAVE_LIMIT = 64 * 1024 * 1024;
function validId(x: number) {
  return Number.isSafeInteger(x) && x > 0 && x < ceiling;
}
function sortedInsert(bucket: number[], id: number) {
  let lo = 0,
    hi = bucket.length;
  while (lo < hi) {
    const i = (lo + hi) >>> 1;
    if (bucket[i] < id) lo = i + 1;
    else hi = i;
  }
  bucket.splice(lo, 0, id);
}

export class Foundation {
  #def: Definition;
  #extension?: Nexus;
  #session?: PlayerSession;
  #identities = new Map<number, Identity>();
  #names = new Map<string, number>();
  #autonomy = new Map<number, boolean>();
  #allowed = new Map<number, string[]>();

  #s: State;
  #rows = new Map<number, Row>();
  #groups = new Map<string, number[]>();
  #busy = new Map<number, Job>();
  #q = new Agenda();
  #graph: Relations;
  #trace: Entry[] = [];
  #limit: number;
  #hooks = new Map<string, string[]>();
  #metrics = {
    queries: 0,
    evaluations: 0,
    decisions: 0,
    rejected: 0,
    changes: 0,
    cancellations: 0,
  };
  private constructor(
    def: Definition,
    seed: number,
    hash: string,
    trace: number,
  ) {
    this.#def = def;
    this.#limit = trace;
    this.#graph = new Relations(def.db, def.limits.edges);
    this.#s = {
      schema: 2,
      engine: VERSION,
      mode: "exact",
      game: def.data.id,
      hash,
      modules: Object.fromEntries(
        def.data.modules.map((m) => [m.id, m.version]),
      ),
      seed,
      rng: seed,
      clock: 0,
      seq: 0,
      events: 0,
      entitySeq: 0,
      itemSeq: 0,
      world: { ...def.world },
      locations: Object.fromEntries(
        [...def.db.places].map(([k, l]) => [k, { ...l.fields }]),
      ),
      counts: Object.fromEntries([...def.db.actions.keys()].map((k) => [k, 0])),
      failures: 0,
      born: 0,
      removed: 0,
      entities: [],
      edges: [],
      queue: [],
    };
    for (const [key, ev] of def.db.events)
      if (ev.on) {
        const k = ev.on + ":" + (ev.filter ?? "*");
        const hooks = this.#hooks.get(k) ?? [];
        check(hooks.length < 16, "subscription fanout", "LIMIT");
        hooks.push(key);
        this.#hooks.set(k, hooks);
      }
  }
  static async open(
    raw: string,
    seed = 42,
    save?: string,
    trace = 96,
    pause?: () => Promise<void>,
    answers?: Answer,
  ) {
    check(Number.isInteger(seed) && seed >= 0 && seed <= 4294967295, "seed");
    check(Number.isInteger(trace) && trace >= 0 && trace <= 512, "trace");
    const ext = decode(raw, 1048576)?.schema === 3 ? compile(raw) : undefined;
    const def = ext?.def ?? readBundle(raw);
    const w = new Foundation(
      def,
      seed,
      await digest(ext?.data ?? def.data),
      trace,
    );
    let input = save === undefined ? undefined : decode(save, SAVE_LIMIT);
    let plans: Birth[] = [];
    let initial = 0;
    if (ext) {
      w.#extension = ext;
      if (save !== undefined) {
        check(
          input?.schema === 3 &&
            input.engine === ANIMA &&
            input.hash === w.hash,
          "ANIMA module fingerprint mismatch",
          "VERSION",
        );
        check(answers === undefined, "cannot replace saved answers");
        check(
          input.session?.turns &&
            Object.keys(input.session.turns).length <= def.limits.population,
          "turn budget",
        );
        w.#session = parse(Session, input.session);
        const { session, ...rest } = input;
        input = { ...rest, schema: 2, engine: VERSION };
        check(
          Number.isInteger(input.seed) &&
            input.seed >= 0 &&
            input.seed <= 4294967295,
          "seed",
        );
      } else
        w.#session = {
          generator: 1,
          answers: parse(Answers, answers ?? {}),
          party: [],
          ended: false,
          turns: {},
        };
      plans = ext.roster(input?.seed ?? seed, w.#session.answers);
      for (const k of def.db.kinds.values()) initial += k.initial;
      for (const { kit, projected, ...identity } of plans) {
        const id = ++initial;
        w.#identities.set(id, identity);
        w.#names.set(identity.key, id);
        if (kit.autonomy !== undefined) w.#autonomy.set(id, kit.autonomy);
        if (kit.allow) w.#allowed.set(id, kit.allow);
      }
    } else check(answers === undefined, "creation requires ANIMA");
    if (save !== undefined) {
      await w.#load(input, pause);
      if (ext) {
        w.#validateSession(initial);
        for (const id of w.#identities.keys())
          if (!w.#rows.has(id)) {
            w.#identities.delete(id);
            w.#autonomy.delete(id);
            w.#allowed.delete(id);
          }
      }
    } else {
      for (const [k, d] of def.db.kinds)
        for (let i = 0; i < d.initial; i++) w.#create(k, 0, true);
      for (const x of plans) w.#create(x.kind, 0, true, x);
      for (const x of plans) {
        const id = w.#names.get(x.key)!;
        for (const l of x.kit.links ?? [])
          w.#graph.insert(l.type, id, w.#names.get(l.to)!);
        if (x.kit.after) w.schedule(x.kit.after, 1, id);
      }
      for (const [k, ev] of def.db.events)
        if (ev.start) w.#schedule("event", k, 0, 0, ev.start, 0, 0, !!ev.every);
      if (ext) {
        const { entry, warmup } = ext.data;
        if (warmup) w.advance(warmup);
        const selected = entry.creator ? ["$entry"] : entry.initial;
        w.#change(selected.map((k) => w.#names.get(k)!));
      }
    }
    return w;
  }
  get answers() {
    return structuredClone(this.#session?.answers);
  }
  get creation() {
    return structuredClone(this.#extension?.spec ?? null);
  }
  get controllers() {
    const s = this.#session;
    return s
      ? {
          mode: this.#extension!.data.entry.mode,
          party: [...s.party],
          ended: s.ended,
        }
      : null;
  }
  resolve(key: string) {
    const id = this.#names.get(key);
    return id && this.#rows.has(id) ? id : null;
  }
  #baseAuto(e: Row) {
    return (
      (this.#extension && this.#autonomy.get(e.id)) ??
      this.#def.db.kinds.get(e.kind)!.control === "utility"
    );
  }
  #auto(e: Row) {
    return this.#baseAuto(e) && !this.#session?.party.includes(e.id);
  }
  #permitted(ids: number[]) {
    const e = this.#extension!.data.entry;
    check(
      ids.length <= (e.mode === "party" ? e.limit : 1) &&
        new Set(ids).size === ids.length,
      "party limit",
    );
    for (const id of ids) {
      const row = this.#rows.get(id);
      check(row, "unavailable controller " + id);
      const key = this.#identities.get(id)?.key;
      check(
        (!!key && key === e.successor) ||
          (e.mode === "create" && key === "$entry") ||
          (e.mode === "fixed" && key === e.initial[0]) ||
          ((e.mode === "possess" || e.mode === "party") &&
            e.eligible.includes(row.kind)),
        "controller permission",
      );
    }
  }
  #validateSession(initial: number) {
    const s = this.#session!,
      e = this.#extension!.data.entry;
    check(
      this.#s.entitySeq >= initial && this.time >= this.#extension!.data.warmup,
      "initial state",
    );
    this.#permitted(s.party);
    check(
      !s.ended ||
        (!s.party.length && e.onLoss === "end" && e.mode !== "observer"),
      "invalid game over",
    );
    if (e.mode === "create" || e.mode === "fixed") {
      const main = this.resolve(e.creator ? "$entry" : e.initial[0]),
        next = main ?? (e.successor ? this.resolve(e.successor) : null);
      check(
        next
          ? s.party[0] === next
          : !s.party.length && s.ended === (e.onLoss === "end"),
        "entry controller",
      );
    }
    for (const k of Object.keys(s.turns))
      check(
        this.#rows.has(+k) && s.turns[k] <= this.#s.events,
        "invalid cursor",
      );
  }
  assign(ids: number[]) {
    check(
      this.#session &&
        !this.#session.ended &&
        ["party", "possess"].includes(this.#extension!.data.entry.mode),
      "controller locked",
    );
    this.#room();
    this.#change(ids);
  }
  #change(ids: number[]) {
    this.#permitted(ids);
    const s = this.#session!;
    const release = s.party.filter(
      (id) =>
        !ids.includes(id) &&
        !this.#busy.has(id) &&
        this.#baseAuto(this.#rows.get(id)!),
    );
    const cancel = ids
      .map((id) => this.#busy.get(id))
      .filter((j) => j?.kind === "wake");
    check(
      this.#q.size - cancel.length + release.length <= this.#def.limits.jobs,
      "controller queue budget",
      "LIMIT",
    );
    for (const j of cancel) this.#cancel(j!.id);
    s.party = [...ids];
    for (const id of release) this.#schedule("wake", "", id, 0, 1, 0);
  }
  withdraw(id: number) {
    check(this.#session?.party.includes(id), "controller permission");
    const j = this.#busy.get(id);
    check(j?.kind === "act", "no pending interaction");
    this.#cancel(j.id);
    this.#record(j, "cancel", "withdrawn");
  }
  get time() {
    return this.#s.clock;
  }
  get day() {
    return this.#def.data.day;
  }
  get hash() {
    return this.#s.hash;
  }
  get metrics() {
    return { ...this.#metrics };
  }
  get stats() {
    const s = this.#s;
    return {
      time: s.clock,
      population: this.#rows.size,
      queue: this.#q.size,
      edges: this.#graph.size,
      events: s.events,
      failures: s.failures,
      born: s.born,
      removed: s.removed,
      trace: this.#trace.length,
      world: { ...s.world },
      counts: { ...s.counts },
    };
  }
  history() {
    return structuredClone(this.#trace);
  }
  #record(j: Job, kind: string, detail: string, changes: string[] = []) {
    if (!this.#limit) return;
    if (this.#trace.length >= this.#limit) this.#trace.shift();
    this.#trace.push({
      id: j.id,
      parent: j.parent,
      kind,
      name: j.name,
      actor: j.owner,
      target: j.target,
      time: this.time,
      detail,
      changes,
    });
  }
  inspect(id: number) {
    const e = this.#rows.get(id);
    check(e, "unavailable entity " + id, "REFERENCE");
    const base = this.#identities.get(id);
    let identity;
    if (this.#extension) {
      const properties: Identity["properties"] = {},
        references: Record<string, number | null> = {};
      for (const [key, f] of this.#extension.fields.get(e.kind)!) {
        const n = f.slot ? e.values[f.slot] : 0;
        const v = f.slot
          ? f.type === "enum"
            ? f.options![n]
            : f.type === "boolean"
              ? !!n
              : n
          : (base?.properties[key] ?? f.default);
        if (f.visible) properties[key] = v;
        if (f.visible && f.type === "ref")
          references[key] = this.resolve(v as string);
      }
      identity = { ...base, properties, references };
    }
    return structuredClone({
      ...e,
      ...(identity ? { identity } : {}),
      pending: this.#busy.get(id) ?? null,
    });
  }
  list(limit = 200) {
    check(Number.isInteger(limit) && limit > 0 && limit <= 10000, "list limit");
    const out: number[] = [];
    for (const id of this.#rows.keys()) {
      out.push(id);
      if (out.length === limit) break;
    }
    return out;
  }
  query(kind: string, place: string) {
    return this.#groups.get(kind + "/" + place)?.slice() ?? [];
  }
  neighbors(id: number) {
    return structuredClone(this.#graph.neighbors(id));
  }
  snapshot() {
    return structuredClone({
      ...this.#s,
      ...(this.#session
        ? { schema: 3, engine: ANIMA, session: this.#session }
        : {}),
      entities: [...this.#rows.values()],
      edges: this.#graph.snapshot(),
      queue: this.#q.snapshot(),
    });
  }
  save() {
    return canonical(this.snapshot());
  }
  fingerprint() {
    return digest(this.snapshot());
  }
  #index(e: Row, add: boolean) {
    const key = e.kind + "/" + e.place;
    const bucket = this.#groups.get(key) ?? [];
    if (add) {
      sortedInsert(bucket, e.id);
      this.#groups.set(key, bucket);
    } else {
      bucket.splice(bucket.indexOf(e.id), 1);
      if (!bucket.length) this.#groups.delete(key);
    }
  }
  #create(key: string, parent: number, initial = false, plan?: Birth) {
    const s = this.#s,
      id = ++s.entitySeq,
      k = this.#def.db.kinds.get(key)!;
    const e: Row = {
      id,
      kind: key,
      place: plan?.kit.place ?? k.place,
      values: this.#def.attributes(k),
      bag: {},
      ready: {},
      last: "",
      failed: "",
      goal: null,
    };
    if (plan) Object.assign(e.values, plan.projected);
    const stock = plan ? { ...k.stock, ...plan.kit.stock } : k.stock;
    for (const name of Object.keys(stock).sort())
      e.bag[name] = {
        n: stock[name],
        serial: this.#def.db.items.get(name)!.unique ? ++s.itemSeq : 0,
        worn: false,
      };
    if (plan) {
      for (const key of plan.kit.equip ?? []) {
        check(e.bag[key] && !e.bag[key].worn, "missing equipment " + key);
        e.bag[key].worn = true;
      }
      validateBag(this.#def.db, e);
    }
    this.#rows.set(id, e);
    this.#index(e, true);
    s.born++;
    if (this.#extension ? this.#baseAuto(e) : k.control === "utility") {
      s.rng = next(s.rng);
      this.#schedule(
        "wake",
        "",
        id,
        0,
        (initial ? 0 : 1) + (s.rng % this.#def.data.spread),
        parent,
      );
    }
    return id;
  }
  #remove(e: Row, parent: number) {
    const id = e.id;
    for (const seq of this.#q.owned(id)) this.#cancel(seq);
    for (const seq of this.#q.targeting(id).sort((a, b) => a - b)) {
      const j = this.#cancel(seq)!;
      const owner = this.#rows.get(j.owner)!;
      owner.failed = j.name;
      this.#s.failures++;
      this.#record(j, "cancel", "target removed by " + parent);
      if (this.#auto(owner)) this.#schedule("wake", "", owner.id, 0, 1, parent);
    }
    this.#graph.clear(id);
    this.#index(e, false);
    this.#rows.delete(id);
    this.#s.removed++;
    const session = this.#session;
    if (session) {
      delete session.turns[id];
      this.#identities.delete(id);
      this.#allowed.delete(id);
      this.#autonomy.delete(id);
      if (session.party.includes(id)) {
        session.party = session.party.filter((i) => i !== id);
        if (!session.party.length) {
          const policy = this.#extension!.data.entry;
          const next = policy.successor && this.resolve(policy.successor);
          if (next) this.#change([next]);
          else session.ended = policy.onLoss === "end";
        }
      }
    }
  }
  #schedule(
    kind: Job["kind"],
    name: string,
    owner: number,
    target: number,
    delay: number,
    parent: number,
    depth = 0,
    repeat = false,
  ) {
    check(this.#q.size < this.#def.limits.jobs, "queue capacity", "LIMIT");
    const job = {
      id: ++this.#s.seq,
      at: this.time + delay,
      kind,
      name,
      owner,
      target,
      parent,
      depth,
      repeat,
    };
    this.#q.push(job);
    if (kind !== "event") this.#busy.set(owner, job);
    return job;
  }
  #cancel(seq: number) {
    const j = this.#q.cancel(seq);
    if (j) {
      this.#metrics.cancellations++;
      if (j.kind !== "event") this.#busy.delete(j.owner);
    }
    return j;
  }
  cancel(id: number) {
    if (this.#q.get(id)?.kind !== "event") return false;
    this.#cancel(id);
    return true;
  }
  schedule(name: string, delay: number, owner = 0) {
    this.#room();
    check(
      this.#def.db.events.has(name) &&
        (!owner || this.#rows.has(owner)) &&
        Number.isInteger(owner) &&
        Number.isInteger(delay) &&
        delay >= 1 &&
        delay <= 1000000,
      "invalid schedule",
    );
    return this.#schedule("event", name, owner, 0, delay, 0).id;
  }
  intervene(k: string, v: number) {
    check(Object.hasOwn(this.#s.world, k), "unknown intervention " + k);
    this.#s.world[k] = integer(v);
  }
  goal(id: number, name: string, ttl: number, bonus: number) {
    const e = this.#rows.get(id);
    check(
      e &&
        this.#def.db.kinds.get(e.kind)!.actions.includes(name) &&
        Number.isInteger(ttl) &&
        ttl > 0 &&
        ttl <= 1e6 &&
        Number.isInteger(bonus) &&
        bonus >= 0 &&
        bonus <= 1e6,
      "invalid goal",
    );
    e.goal = { name, until: this.time + ttl, bonus };
  }
  #field(c: Context, key: string): [Bag, string] {
    const [side, k] = key.split(".");
    const bag =
      side === "world"
        ? this.#s.world
        : side === "local"
          ? c.local
          : side === "location" && c.actor
            ? this.#s.locations[c.actor.place]
            : side === "actor"
              ? c.actor?.values
              : side === "target"
                ? c.target?.values
                : undefined;
    check(bag && Object.hasOwn(bag, k), "missing " + key);
    return [bag, k];
  }
  #value(x: unknown, c: Context): number {
    if (typeof x === "number") return x;
    if (typeof x === "string") {
      const [bag, k] = this.#field(c, x);
      return bag[k];
    }
    const [op, a, b] = x as [string, string, string];
    if (op === "qty" || op === "equipped") {
      const owner = a === "actor" ? c.actor : c.target;
      check(owner, "inventory owner");
      const stack = owner.bag[b];
      return op === "qty" ? (stack?.n ?? 0) : Number(!!stack?.worn);
    }
    if (op === "edge" || op === "linked") {
      const edge = this.#graph.get(a, c.actor!.id, c.target!.id);
      return op === "linked" ? Number(!!edge) : (edge?.values[b] ?? 0);
    }
    const left = this.#value(a, c);
    if (op === "not") return +!left;
    if (op === "and" && !left) return 0;
    if (op === "or" && left) return 1;
    const right = this.#value(b, c);
    switch (op) {
      case "+":
        return integer(left + right);
      case "-":
        return integer(left - right);
      case "*":
        return integer(left * right);
      case "min":
        return Math.min(left, right);
      case "max":
        return Math.max(left, right);
      case "==":
        return +(left === right);
      case "!=":
        return +(left !== right);
      case "<":
        return +(left < right);
      case ">":
        return +(left > right);
      case "<=":
        return +(left <= right);
      case ">=":
        return +(left >= right);
      case "and":
      case "or":
        return +!!right;
      default:
        throw new Fault("INVALID", "operator");
    }
  }
  #eligible(e: Row, a: Action2, key: string, target?: Row) {
    this.#metrics.evaluations++;
    return (
      (!a.at || e.place === a.at) &&
      (!a.target
        ? !target
        : !!target &&
          target !== e &&
          target.kind === a.target &&
          target.place === e.place) &&
      !(e.ready[key] > this.time) &&
      !!this.#value(a.when, { actor: e, target, local: {} })
    );
  }
  #offers(e: Row, deciding = false) {
    const k = this.#def.db.kinds.get(e.kind)!,
      out: Offer[] = [];
    if (k.control === "passive" || this.#busy.get(e.id)?.kind === "act")
      return out;
    for (const key of this.#allowed.get(e.id) ?? k.actions) {
      const a = this.#def.db.actions.get(key)!;
      if ((a.at && a.at !== e.place) || e.ready[key] > this.time) continue;
      const offer = (target?: Row) => {
        try {
          if (!this.#eligible(e, a, key, target)) return;
          const score =
            this.#value(a.score, { actor: e, target, local: {} }) +
            (e.last === key ? a.inertia : 0) +
            (e.goal && e.goal.until > this.time && e.goal.name === key
              ? e.goal.bonus
              : 0) -
            (e.failed === key ? 1 : 0);
          out.push({
            action: key,
            target: target?.id ?? 0,
            score,
            priority: a.priority,
            label: a.label ?? key,
            duration: a.duration,
          });
        } catch (err) {
          if (!(err instanceof Fault)) throw err;
          this.#metrics.rejected++;
        }
      };
      if (!a.target) offer();
      else {
        this.#metrics.queries++;
        const ids = this.#groups.get(a.target + "/" + e.place);
        if (ids) {
          const n = ids.length,
            width = Math.min(n, this.#def.limits.scan);
          const turns = this.#session?.turns;
          const turn = turns?.[e.id] ?? 0;
          // Rotate whole windows then shift the origin, including equal-score ties.
          const start =
            turns && n > width
              ? ((turn % Math.ceil(n / width)) * width +
                  Math.floor(turn / Math.ceil(n / width)) +
                  e.id -
                  1) %
                n
              : 0;
          for (let i = 0; i < width; i++)
            offer(this.#rows.get(ids[start ? (start + i) % n : i]));
        }
      }
    }
    if (deciding && this.#session) {
      const t = this.#session.turns;
      t[e.id] = (t[e.id] ?? 0) + 1;
    }
    return out;
  }
  options(id: number) {
    const e = this.#rows.get(id);
    check(e, "unknown actor");
    return this.#offers(e);
  }
  #begin(e: Row, key: string, target: number, parent: number, detail = "") {
    const k = this.#def.db.kinds.get(e.kind)!,
      a = this.#def.db.actions.get(key);
    const current = this.#busy.get(e.id);
    check(
      a &&
        k.control !== "passive" &&
        (this.#allowed.get(e.id) ?? k.actions).includes(key) &&
        current?.kind !== "act" &&
        Number.isInteger(target) &&
        (target === 0 || this.#rows.has(target)) &&
        this.#eligible(e, a, key, this.#rows.get(target)),
      "intent rejected " + key,
      "INTENT",
    );
    if (current) this.#cancel(current.id);
    const j = this.#schedule("act", key, e.id, target, a.duration, parent);
    this.#record(j, "start", detail);
  }
  intent(id: number, key: string, target = 0) {
    this.#room();
    const e = this.#rows.get(id);
    check(e, "unknown actor " + id, "REFERENCE");
    check(
      !this.#session || this.#session.party.includes(id),
      "controller permission",
    );
    this.#begin(e, key, target, 0);
  }
  #decide(e: Row, parent: number) {
    this.#metrics.decisions++;
    let best: Offer | undefined;
    const offers = this.#offers(e, true);
    for (const offer of offers)
      if (
        !best ||
        offer.priority > best.priority ||
        (offer.priority === best.priority && offer.score > best.score)
      )
        best = offer;
    if (best)
      this.#begin(
        e,
        best.action,
        best.target,
        parent,
        this.#limit
          ? offers
              .slice(0, 8)
              .map((o) => o.action + "#" + o.target + "=" + o.score)
              .join(" ")
          : "",
      );
    else this.#schedule("wake", "", e.id, 0, this.#def.data.idle, parent);
  }
  #transaction(
    j: Job,
    rule: Action2 | { when: unknown; effects: unknown[][] },
  ) {
    const s = this.#s,
      db = this.#def.db,
      actor = this.#rows.get(j.owner),
      target = this.#rows.get(j.target);
    const ctx = { actor, target, local: {} as Bag };
    const tx = new Journal(!!this.#limit),
      posts: Pending[] = [];
    const who = (side: string) => {
      const e = side === "actor" ? actor : target;
      check(e, "missing " + side);
      return e;
    };
    const val = (x: unknown) => this.#value(x, ctx);
    let serial = s.itemSeq,
      spawn = "",
      remove: Row | undefined;
    const moved = new Map<Row, string>();
    const run = (xs: unknown[][]) => {
      for (const instr of xs) {
        const [op, a, b, c, v] = instr as [
          string,
          string,
          string,
          string,
          unknown,
        ];
        switch (op) {
          case "let":
            ctx.local[a] = val(b);
            break;
          case "assert":
            check(val(a), "assertion");
            break;
          case "if":
            if (val(a)) run(instr[2] as unknown[][]);
            break;
          case "set":
          case "add": {
            const [bag, k] = this.#field(ctx, a);
            const n = (op === "add" ? bag[k] : 0) + val(b);
            if (
              this.#extension &&
              (a.startsWith("actor.") || a.startsWith("target."))
            )
              bound(
                this.#extension,
                a.startsWith("actor.") ? actor!.kind : target!.kind,
                k,
                n,
              );
            tx.write(bag, k, n, a);
            break;
          }
          case "give":
          case "take": {
            const n = val(c);
            check(n > 0, "nonpositive units");
            tx.stack(
              db,
              who(a),
              b,
              op === "take" ? -n : n,
              op === "give" && db.items.get(b)!.unique ? ++serial : 0,
            );
            break;
          }
          case "transfer": {
            const from = who(a),
              to = who(b),
              n = val(v),
              id = from.bag[c]?.serial;
            check(n > 0 && from !== to, "transfer quantity or endpoint");
            tx.stack(db, from, c, -n);
            tx.stack(db, to, c, n, id);
            break;
          }
          case "equip":
          case "unequip": {
            const e = who(a);
            check(
              e.bag[b] && e.bag[b].worn === (op === "unequip"),
              "invalid equipment",
            );
            tx.stack(db, e, b, 0, 0, op === "equip");
            break;
          }
          case "link":
          case "unlink":
          case "adjust": {
            const l = actor!.id,
              r = target!.id;
            if (op === "link") {
              this.#graph.insert(a, l, r);
              tx.undo.push(() => this.#graph.drop(this.#graph.get(a, l, r)!));
              tx.note("link " + a);
            } else {
              const edge = this.#graph.get(a, l, r);
              check(edge, "missing relation");
              if (op === "unlink") {
                this.#graph.drop(edge);
                tx.undo.push(() => this.#graph.insert(a, l, r, edge.values));
                tx.note("unlink " + a);
              } else
                tx.write(edge.values, b, edge.values[b] + val(c), a + "." + b);
            }
            break;
          }
          case "move": {
            const e = who(a);
            check(
              !moved.has(e) && db.places.get(e.place)!.exits.includes(b),
              "no route " + b,
            );
            moved.set(e, b);
            tx.note("move " + e.id + " " + b);
            break;
          }
          case "spawn":
            check(!spawn, "one spawn per transaction");
            spawn = a;
            break;
          case "remove":
            check(!remove, "one removal per transaction");
            remove = who(a);
            break;
          case "emit":
            posts.push({ name: a, owner: j.owner, delay: Number(b) });
            break;
          default:
            throw new Fault("INVALID", "effect");
        }
      }
    };
    const notify = (hook: string, key: string, id: number) => {
      for (const k of [hook + ":*", hook + ":" + key])
        for (const name of this.#hooks.get(k) ?? [])
          posts.push({ name, owner: id, delay: 1 });
    };
    try {
      if (j.kind === "act")
        check(
          this.#eligible(actor!, rule as Action2, j.name, target),
          "stale precondition",
        );
      else if (!val(rule.when)) {
        this.#record(j, "skip", "condition");
        return true;
      }
      run(rule.effects);
      if (j.kind === "act") notify("finish", j.name, j.owner);
      if (remove) {
        check(!Object.keys(remove.bag).length, "nonempty container");
        notify("delete", remove.kind, 0);
      }
      if (spawn) {
        check(
          this.#rows.size - Number(!!remove) < this.#def.limits.population,
          "population capacity",
          "LIMIT",
        );
        notify("create", spawn, s.entitySeq + 1);
      }
      check(!posts.length || j.depth < 8, "cascade depth", "LIMIT");
      // Reserve the current actor's next decision, recurrence and a possible spawn.
      const reserve =
        Number(!!spawn && db.kinds.get(spawn)!.control === "utility") +
        Number(j.repeat || (j.kind === "act" && this.#auto(actor!)));
      check(
        this.#q.size + posts.length + reserve <= this.#def.limits.jobs,
        "queue budget",
        "LIMIT",
      );
    } catch (error) {
      tx.rollback();
      if (!(error instanceof Fault)) throw error;
      s.failures++;
      this.#record(j, "rollback", error.message);
      return false;
    }
    this.#metrics.changes += tx.undo.length;
    s.itemSeq = serial;
    for (const [e, place] of moved) {
      this.#index(e, false);
      e.place = place;
      this.#index(e, true);
    }
    if (remove) {
      this.#remove(remove, j.id);
      tx.note("remove " + remove.id);
    }
    if (spawn) {
      const id = this.#create(spawn, j.id);
      tx.note("spawn " + id);
    }
    for (const p of posts)
      if (!p.owner || this.#rows.has(p.owner))
        this.#schedule("event", p.name, p.owner, 0, p.delay, j.id, j.depth + 1);
    this.#record(j, "complete", "", tx.changes);
    return true;
  }
  #room() {
    const s = this.#s;
    check(
      s.seq < ceiling &&
        s.itemSeq < ceiling &&
        s.entitySeq < ceiling &&
        s.clock < ceiling,
      "clock or identity exhausted",
      "LIMIT",
    );
  }
  advance(until: number, budget = 100000) {
    check(
      Number.isSafeInteger(until) &&
        until >= this.time &&
        until < ceiling &&
        Number.isInteger(budget) &&
        budget > 0 &&
        budget <= 1e6,
      "advance budget",
      "LIMIT",
    );
    const s = this.#s,
      db = this.#def.db;
    while (this.#q.size && this.#q.peek().at <= until) {
      this.#room();
      check(budget-- > 0, "event budget", "LIMIT");
      const j = this.#q.cancel(this.#q.peek().id)!;
      s.clock = j.at;
      s.events++;
      if (j.kind === "event") {
        const ev = db.events.get(j.name)!;
        this.#transaction(j, ev);
        if (j.repeat)
          this.#schedule("event", j.name, 0, 0, ev.every!, j.id, 0, true);
      } else {
        this.#busy.delete(j.owner);
        const e = this.#rows.get(j.owner)!;
        if (j.kind === "act") {
          const a = db.actions.get(j.name)!,
            ok = this.#transaction(j, a);
          if (ok) {
            s.counts[j.name]++;
            e.last = j.name;
            e.failed = "";
          } else e.failed = j.name;
          if (a.cooldown || !ok)
            e.ready[j.name] =
              this.time + Math.max(a.cooldown, ok ? 0 : this.#def.data.idle);
        }
        if (this.#rows.has(j.owner) && this.#auto(e)) this.#decide(e, j.id);
      }
    }
    s.clock = until;
  }
  async #load(input: ReturnType<typeof decode>, pause?: () => Promise<void>) {
    let batch = 0;
    check(
      input?.schema === 2 && input.engine === VERSION,
      "expected FOUNDATION save",
      "VERSION",
    );
    const limits = this.#def.limits;
    for (const [k, max] of Object.entries({
      entities: limits.population,
      queue: limits.jobs,
      edges: limits.edges,
    }))
      check(
        Array.isArray(input[k]) && input[k].length <= max,
        "oversized " + k,
        "LIMIT",
      );
    const s = parse(Save2, { ...input, entities: [], edges: [], queue: [] }),
      old = this.#s,
      db = this.#def.db;
    check(
      s.hash === old.hash &&
        s.game === old.game &&
        canonical(s.modules) === canonical(old.modules),
      "module fingerprint mismatch",
      "VERSION",
    );
    // Fail early on invalid rows instead of accumulating thousands of schema issues.
    for (const [table, validator] of [
      ["entities", Save2.shape.entities.element],
      ["edges", Save2.shape.edges.element],
      ["queue", Save2.shape.queue.element],
    ] as const) {
      for (const row of input[table]) {
        if (pause && ++batch % 512 === 0) await pause();
        check(
          row && typeof row === "object" && Object.keys(row).length <= 12,
          "invalid " + table + " row",
        );
        if (table === "entities")
          for (const [k, max] of [
            ["values", 24],
            ["ready", 24],
            ["bag", 16],
          ] as const)
            check(
              row[k] && Object.keys(row[k]).length <= max,
              "entity field limit " + k,
            );
        if (table === "edges")
          check(
            row.values && Object.keys(row.values).length <= 8,
            "edge field limit",
          );
        if (!validator.safeParse(row).success)
          throw new Fault(
            "SCHEMA",
            table + " invalid row " + String(row.id ?? row.type).slice(0, 60),
          );
      }
    }
    // Input is a private JSON tree. Row schemas have no defaults or transforms.
    s.entities = input.entities;
    s.queue = input.queue;
    s.edges = input.edges;
    check(
      s.born === s.entitySeq &&
        s.born - s.removed === s.entities.length &&
        s.events <= s.seq &&
        s.clock < ceiling &&
        s.seq < ceiling &&
        s.entitySeq < ceiling &&
        s.itemSeq < ceiling,
      "counters",
    );
    check(
      sameKeys(s.world, old.world) &&
        sameKeys(s.counts, old.counts) &&
        Object.values(s.counts).reduce((x, y) => x + y, 0) <= s.events,
      "world or counts",
    );
    check(Object.keys(s.locations).length === db.places.size, "locations");
    for (const [k, p] of db.places)
      check(
        s.locations[k] && sameKeys(s.locations[k], p.fields),
        "location " + k,
      );
    const serials = new Set<number>();
    let previous = 0;
    for (const e of s.entities) {
      if (pause && ++batch % 512 === 0) await pause();
      const k = db.kinds.get(e.kind);
      check(
        k &&
          e.id > previous &&
          e.id <= s.entitySeq &&
          db.places.has(e.place) &&
          sameKeys(e.values, this.#def.attributes(k)),
        "entity " + e.id,
      );
      if (this.#extension) {
        const x = this.#identities.get(e.id);
        check(!x || x.kind === e.kind, "authored kind");
        for (const [key, v] of Object.entries(e.values))
          bound(this.#extension, e.kind, key, v);
      }
      previous = e.id;
      for (const key of [e.last, e.failed])
        check(!key || k.actions.includes(key), "action feedback");
      if (e.goal)
        check(
          k.actions.includes(e.goal.name) && e.goal.until <= s.clock + 1e6,
          "goal",
        );
      for (const [key, t] of Object.entries(e.ready))
        check(
          k.actions.includes(key) &&
            t <=
              s.clock +
                Math.max(db.actions.get(key)!.cooldown, this.#def.data.idle),
          "cooldown",
        );
      validateBag(db, e);
      for (const { serial } of Object.values(e.bag))
        if (serial) {
          check(
            serial <= s.itemSeq && !serials.has(serial),
            "duplicate serial",
          );
          serials.add(serial);
        }
      this.#rows.set(e.id, e);
      this.#index(e, true);
    }
    for (const edge of s.edges) {
      if (pause && ++batch % 512 === 0) await pause();
      check(this.#rows.has(edge.a) && this.#rows.has(edge.b), "dangling edge");
      this.#graph.insert(edge.type, edge.a, edge.b, edge.values);
    }
    for (const j of s.queue) {
      if (pause && ++batch % 512 === 0) await pause();
      const owner = this.#rows.get(j.owner);
      check(
        validId(j.id) &&
          j.id <= s.seq &&
          j.parent < j.id &&
          j.at >= s.clock &&
          j.at <= s.clock + 1e6 &&
          (!j.owner || owner),
        "job reference",
      );
      if (j.kind === "event") {
        const event = db.events.get(j.name);
        check(
          event &&
            !j.target &&
            (!j.repeat || (!!event.every && !j.owner && !j.depth)),
          "event job",
        );
      } else {
        check(
          owner && !this.#busy.has(owner.id) && !j.repeat && !j.depth,
          "pending owner",
        );
        const k = db.kinds.get(owner.kind)!;
        if (j.kind === "wake")
          check(
            this.#auto(owner) &&
              !j.target &&
              !j.name &&
              j.at <=
                s.clock + Math.max(this.#def.data.spread, this.#def.data.idle),
            "wakeup",
          );
        else {
          const a = db.actions.get(j.name);
          check(
            a &&
              k.control !== "passive" &&
              (this.#allowed.get(owner.id) ?? k.actions).includes(j.name) &&
              j.at >= a.duration &&
              j.at <= s.clock + a.duration &&
              (!a.target
                ? !j.target
                : this.#rows.get(j.target)?.kind === a.target &&
                  j.target !== j.owner),
            "pending action",
          );
        }
        this.#busy.set(owner.id, j);
      }
      this.#q.push(j);
    }
    for (const e of s.entities)
      check(!this.#auto(e) || this.#busy.has(e.id), "missing controller wake");
    s.entities = [];
    s.edges = [];
    s.queue = [];
    this.#s = s;
  }
}
