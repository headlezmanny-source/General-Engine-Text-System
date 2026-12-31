import {
  check,
  decode,
  digest,
  ENGINE,
  MAX,
  migrate,
  parse,
  readPackage,
  SaveSchema,
  SAVE_BYTES,
  unique,
  values,
  type Action,
  type Entity,
  type Game,
  type Group,
  type Job,
  type Save,
  type Values,
} from "./schema.ts";
import { Queue, next } from "./queue.ts";
type Actor = Entity & {
  group: Group;
  job?: Job;
  slot: number;
  reachable: Map<string, Plan[]>;
};
type Change = { key: string; before: number; after: number; by: string };
type Choice = { action: string; reason: string; score?: number };
type Trace = {
  id: number;
  parent: number;
  time: number;
  actor: string;
  kind: string;
  action?: string;
  changes: Change[];
  choices?: Choice[];
  text?: string;
};
type Def = Game["attributes"][number];
type Plan = {
  a: Action;
  cost: [string, number][];
  weights: [string, number][];
  rules: Game["rules"];
};
const horizon = 1e13;
export class Engine {
  #game: Game;
  #state: Save;
  #actors = new Map<string, Actor>();
  #places = new Map<string, Actor[]>();
  #graph: Map<string, Game["locations"][number]>;
  #plans = new Map<string, Plan>();
  #defs: Map<string, Def>;
  #q = new Queue();
  #log: Trace[] = [];
  #limit: number;
  #cursor = 0;
  #evaluations = 0;
  #decisions = 0;
  // Non-reentrant completion. Reuse at most 16 action plus 16 x 16 rule slots.
  #scratch: Change[] = [];
  #writes = 0;
  get metrics() {
    return {
      evaluations: this.#evaluations,
      decisions: this.#decisions,
      undoSlots: this.#scratch.length,
    };
  }
  #waiting = new Set<Actor>();
  static async open(raw: string, seed = 42, save?: string, trace = 96) {
    check(
      Number.isInteger(seed) && seed >= 0 && seed <= 4294967295,
      "uint32 seed",
    );
    check(
      Number.isInteger(trace) && trace >= 0 && trace <= 512,
      "trace capacity",
    );
    const g = readPackage(raw);
    const hash = await digest(g);
    const world = new Engine(g, hash, seed, trace);
    if (save !== undefined) {
      const data = decode(save, SAVE_BYTES);
      // Bound error amplification before structural validation visits each row.
      for (const table of [data?.entities, data?.queue]) {
        if (Array.isArray(table))
          check(table.length <= MAX, "row count", "LIMIT");
      }
      world.#restore(parse(SaveSchema, migrate(data)));
    }
    return world;
  }
  private constructor(g: Game, hash: string, seed: number, trace: number) {
    this.#limit = trace;
    this.#game = g;
    this.#graph = unique(g.locations);
    this.#defs = unique(g.attributes);
    for (const l of g.locations) this.#places.set(l.id, []);
    for (const a of g.actions)
      this.#plans.set(a.id, {
        a,
        cost: Object.entries(a.cost),
        weights: Object.entries(a.weights),
        rules: g.rules.filter((r) => r.on === "*" || r.on === a.id),
      });
    const s = (this.#state = {
      game: g.manifest.id,
      version: g.manifest.version,
      engine: ENGINE,
      hash,
      mode: "exact",
      schema: 1,
      seed,
      rng: seed,
      clock: 0,
      seq: 0,
      events: 0,
      counts: Object.fromEntries(g.actions.map((a) => [a.id, 0])),
      entities: [],
      queue: [],
      world: { ...g.world },
    } as Save);
    for (const p of g.groups) {
      // Only static topology is cached. Live conditions are checked at every decision.
      const reachable = new Map(
        g.locations.map((l) => [
          l.id,
          p.actions
            .map((k) => this.#plans.get(k)!)
            .filter((plan) => this.#reachable(l.id, plan.a)),
        ]),
      );
      for (let n = 1; n <= p.count; n++) {
        const id = p.id + ":" + n;
        const actor = {
          id,
          at: p.at,
          group: p,
          slot: 0,
          reachable,
          values: { ...p.values },
          ready: {},
        };
        this.#actors.set(id, actor);
        this.#place(actor, p.at);
        if (p.controller === "utility") {
          s.rng = next(s.rng);
          this.#schedule(actor, null, s.rng % g.spread, 0);
        }
      }
    }
  }
  // Swap removal keeps the bucket dense. Public listings sort by stable ID.
  #place(e: Actor, at: string) {
    const bucket = this.#places.get(at)!;
    e.at = at;
    e.slot = bucket.length;
    bucket.push(e);
  }
  #move(e: Actor, to: string) {
    const bucket = this.#places.get(e.at)!,
      last = bucket.pop()!;
    if (last !== e) {
      bucket[e.slot] = last;
      last.slot = e.slot;
    }
    this.#place(e, to);
  }
  #restore(s: Save) {
    const old = this.#state;
    check(
      s.game === old.game && s.version === old.version && s.hash === old.hash,
      "package mismatch",
      "VERSION",
    );
    values(this.#game, "world", s.world);
    check(
      s.entities.length === this.#actors.size && s.events <= s.seq,
      "state counters",
    );
    check(
      Object.keys(s.counts).length === this.#plans.size &&
        Object.keys(s.counts).every((k) => this.#plans.has(k)) &&
        Object.values(s.counts).reduce((a, b) => a + b, 0) <= s.events,
      "action counters",
    );
    const ids = unique(s.entities),
      seen = new Set<number>();
    this.#q = new Queue();
    for (const set of this.#places.values()) set.length = 0;
    for (const e of this.#actors.values()) {
      const row = ids.get(e.id);
      check(
        row && this.#places.has(row.at),
        "missing entity or location " + e.id,
      );
      values(this.#game, "self", row.values);
      for (const [key, v] of Object.entries(row.ready))
        check(
          e.group.actions.includes(key) &&
            v <= s.clock + this.#plans.get(key)!.a.cooldown,
          "cooldown " + key,
        );
      Object.assign(e, row);
      e.job = undefined;
      this.#place(e, e.at);
    }
    for (const job of s.queue) {
      const e = this.#actors.get(job.actor);
      check(
        e &&
          !e.job &&
          job.at >= s.clock &&
          job.seq <= s.seq &&
          job.parent < job.seq &&
          !seen.has(job.seq),
        "invalid scheduled job",
      );
      seen.add(job.seq);
      if (job.action !== null) {
        const a = this.#plans.get(job.action)?.a;
        check(
          a &&
            e.group.controller !== "passive" &&
            job.priority === 0 &&
            e.group.actions.includes(a.id) &&
            this.#reachable(e.at, a) &&
            job.at <= s.clock + a.duration &&
            job.at >= a.duration &&
            job.parent > 0,
          "invalid pending action",
        );
      } else {
        check(
          job.priority === 1 &&
            e.group.controller === "utility" &&
            job.at <=
              s.clock + (job.parent ? this.#game.idle : this.#game.spread),
          "invalid wakeup",
        );
        if (job.parent) this.#waiting.add(e);
      }
      e.job = job;
      this.#q.push(job);
    }
    for (const e of this.#actors.values())
      check(e.group.controller !== "utility" || e.job, "missing wakeup");
    s.entities = [];
    s.queue = [];
    this.#state = s;
  }
  get time() {
    return this.#state.clock;
  }
  get day() {
    return this.#game.day;
  }
  get hash() {
    return this.#state.hash;
  }
  get stats() {
    const s = this.#state;
    return {
      time: s.clock,
      events: s.events,
      counts: { ...s.counts },
      world: { ...s.world },
      population: this.#actors.size,
      queue: this.#q.size,
      trace: this.#log.length,
    };
  }
  at(place: string) {
    return (this.#places.get(place) ?? []).map((e) => e.id).sort();
  }
  inspect(id: string) {
    const e = this.#actor(id);
    return {
      id,
      at: e.at,
      values: { ...e.values },
      ready: { ...e.ready },
      pending: e.job ? { ...e.job } : null,
      controller: e.group.controller,
    };
  }
  history() {
    return structuredClone(
      this.#log.slice(this.#cursor).concat(this.#log.slice(0, this.#cursor)),
    );
  }
  #record(t: Trace) {
    if (this.#log.length < this.#limit) this.#log.push(t);
    else if (this.#limit) {
      this.#log[this.#cursor] = t;
      this.#cursor = (this.#cursor + 1) % this.#limit;
    }
  }
  snapshot(): Save {
    const entities = Array.from(
      this.#actors.values(),
      ({ id, at, values, ready }) => ({ id, at, values, ready }),
    );
    return structuredClone({
      ...this.#state,
      entities,
      queue: this.#q.snapshot(),
    });
  }
  save() {
    return JSON.stringify(this.snapshot());
  }
  fingerprint() {
    return digest(this.snapshot());
  }
  #actor(id: string) {
    const e = this.#actors.get(id);
    check(e, "unknown actor " + id);
    return e;
  }
  #bag(e: Actor, k: string) {
    return this.#defs.get(k)!.scope === "world" ? this.#state.world : e.values;
  }
  #test(e: Actor, conditions: Action["when"]) {
    for (const [k, op, v] of conditions) {
      const x = this.#bag(e, k)[k],
        y = typeof v === "number" ? v : this.#bag(e, v)[v];
      if (
        !(op === "eq"
          ? x === y
          : op === "ge"
            ? x >= y
            : op === "gt"
              ? x > y
              : op === "le"
                ? x <= y
                : x < y)
      )
        return k;
    }
    return "";
  }
  #reachable(at: string, a: Action) {
    return (
      (!a.at.length || a.at.includes(at)) &&
      (!a.to || this.#graph.get(at)!.edges.includes(a.to))
    );
  }
  #reason(e: Actor, p: Plan, located = false) {
    this.#evaluations++;
    const a = p.a;
    if (e.job?.action) return "busy";
    if (!located && !this.#reachable(e.at, a)) return "location";
    if (a.peers && this.#places.get(e.at)!.length <= a.peers) return "peers";
    if (a.cooldown && e.ready[a.id] > this.time) return "cooldown";
    const failed = this.#test(e, a.when);
    if (failed) return "requires " + failed;
    for (const [k, n] of p.cost)
      if (this.#bag(e, k)[k] - n < this.#defs.get(k)!.min) return "cost " + k;
    return "";
  }
  #score(e: Actor, p: Plan) {
    let v = p.a.base;
    for (const [k, w] of p.weights) v += this.#bag(e, k)[k] * w;
    return v;
  }
  options(id: string) {
    const e = this.#actor(id);
    if (e.group.controller === "passive") return [];
    return e.group.actions.map((k) => {
      const p = this.#plans.get(k)!,
        reason = this.#reason(e, p);
      return {
        action: k,
        label: p.a.label,
        duration: p.a.duration,
        reason,
        score: this.#score(e, p),
      };
    });
  }
  #schedule(e: Actor, action: string | null, at: number, parent: number) {
    const job: Job = {
      actor: e.id,
      action,
      at,
      parent,
      priority: action ? 0 : 1,
      seq: ++this.#state.seq,
    };
    this.#q.push(job);
    e.job = job;
  }
  #start(e: Actor, p: Plan, parent: number, choices?: Choice[]) {
    const a = p.a,
      s = this.#state;
    if (this.#reason(e, p)) check(false, "intent refused " + a.id, "INTENT");
    if (e.job) {
      this.#q.cancel(e.job.seq);
      this.#waiting.delete(e);
    }
    const id = ++s.seq,
      changes: Change[] = [];
    for (const [k, n] of p.cost) {
      const bag = this.#bag(e, k),
        before = bag[k];
      bag[k] -= n;
      if (this.#limit)
        changes.push({ key: k, before, after: bag[k], by: "cost" });
    }
    this.#schedule(e, a.id, s.clock + a.duration, id);
    if (this.#limit)
      this.#record({
        id,
        parent,
        time: s.clock,
        actor: e.id,
        kind: "start",
        action: a.id,
        choices,
        changes,
      });
  }
  intent(id: string, k: string) {
    const e = this.#actor(id),
      p = this.#plans.get(k);
    check(
      p && e.group.controller !== "passive" && e.group.actions.includes(k),
      "unbound action",
      "INTENT",
    );
    this.#room(this.time, 1);
    this.#start(e, p, 0);
  }
  #choose(e: Actor, parent: number) {
    this.#decisions++;
    const choices: Choice[] | undefined = this.#limit ? [] : undefined;
    let best: Plan | undefined,
      high = -Infinity;
    const available = e.reachable.get(e.at)!;
    if (choices)
      for (const k of e.group.actions)
        if (!this.#reachable(e.at, this.#plans.get(k)!.a))
          choices.push({ action: k, reason: "location" });
    for (const p of available) {
      const k = p.a.id,
        reason = this.#reason(e, p, true);
      if (reason) {
        choices?.push({ action: k, reason });
        continue;
      }
      const score = this.#score(e, p);
      choices?.push({ action: k, reason: "", score });
      if (score > high) {
        best = p;
        high = score;
      }
    }
    if (best) this.#start(e, best, parent, choices);
    else {
      this.#waiting.add(e);
      this.#schedule(e, null, this.time + this.#game.idle, parent);
      if (this.#limit)
        this.#record({
          id: e.job!.seq,
          parent,
          time: this.time,
          actor: e.id,
          kind: "idle-until",
          choices,
          changes: [],
        });
    }
  }
  #complete(e: Actor, job: Job) {
    const p = this.#plans.get(job.action!)!,
      a = p.a;
    this.#writes = 0;
    const changes: Change[] = this.#limit ? [] : this.#scratch;
    let valid = this.#apply(e, a.effects, a.id, changes);
    if (valid)
      for (const r of p.rules)
        if (
          !this.#test(e, r.when) &&
          !this.#apply(e, r.effects, r.id, changes)
        ) {
          valid = false;
          break;
        }
    if (!valid) {
      for (let i = this.#writes - 1; i >= 0; i--) {
        const c = changes[i];
        this.#bag(e, c.key)[c.key] = c.before;
      }
      if (this.#limit) changes.length = 0;
    } else {
      this.#state.counts[a.id]++;
      if (a.to) {
        this.#move(e, a.to);
      }
    }
    if (a.cooldown) e.ready[a.id] = this.time + a.cooldown;
    if (this.#limit) {
      const text = valid
        ? a.text.replace(/\{([^{}]+)\}/g, (_, k) =>
            k === "actor"
              ? e.id
              : k === "place"
                ? this.#graph.get(e.at)!.label
                : String(this.#bag(e, k)[k]),
          )
        : "Transaction rejected · " + a.id;
      this.#record({
        id: job.seq,
        parent: job.parent,
        time: this.time,
        actor: e.id,
        kind: valid ? "complete" : "rollback",
        action: a.id,
        changes,
        text,
      });
    }
  }
  #apply(e: Actor, effects: Action["effects"], by: string, changes: Change[]) {
    for (const [key, op, v] of effects) {
      const d = this.#defs.get(key)!,
        bag = d.scope === "world" ? this.#state.world : e.values;
      const before = bag[key],
        value = typeof v === "number" ? v : this.#bag(e, v)[v];
      let after = op === "set" ? value : before + value;
      if (op === "clamp") after = Math.min(d.max, Math.max(d.min, after));
      if (after < d.min || after > d.max) return false;
      if (before !== after) {
        const row = changes[this.#writes++];
        if (row) {
          row.key = key;
          row.before = before;
          row.after = after;
          row.by = by;
        } else changes.push({ key, before, after, by });
        bag[key] = after;
      }
    }
    return true;
  }
  // Explicit LAB command. Wake idle controllers on the changed world.
  intervene(key: string, value: number) {
    const d = this.#defs.get(key);
    check(
      d?.scope === "world" &&
        Number.isSafeInteger(value) &&
        value >= d.min &&
        value <= d.max,
      "intervention bounds",
    );
    this.#room(this.time, MAX + 1);
    const s = this.#state,
      before = s.world[key],
      id = ++s.seq;
    s.world[key] = value;
    if (this.#limit)
      this.#record({
        id,
        parent: 0,
        time: s.clock,
        actor: "world",
        kind: "set",
        changes: [{ key, before, after: value, by: "lab" }],
      });
    if (this.#waiting.size) {
      const waiting = [...this.#waiting].sort(
        (a, b) => a.job!.seq - b.job!.seq,
      );
      for (const e of waiting) e.job!.at = s.clock;
      const jobs = this.#q.snapshot();
      this.#q = new Queue();
      for (const j of jobs) this.#q.push(j);
    }
  }
  #room(until: number, budget: number) {
    check(
      Number.isSafeInteger(until) &&
        until >= this.time &&
        until <= horizon - 100000 &&
        this.#state.seq + budget * 3 < horizon,
      "time or sequence range",
      "LIMIT",
    );
  }
  advance(until: number, budget = 100000) {
    check(
      Number.isSafeInteger(budget) && budget > 0 && budget <= 1000000,
      "event budget",
      "LIMIT",
    );
    this.#room(until, budget);
    const s = this.#state;
    while (this.#q.size && this.#q.peek().at <= until) {
      if (budget-- <= 0) check(false, "event budget at " + s.clock, "LIMIT");
      const job = this.#q.pop(),
        e = this.#actors.get(job.actor)!;
      e.job = undefined;
      s.clock = job.at;
      s.events++;
      if (job.action) this.#complete(e, job);
      else this.#waiting.delete(e);
      if (e.group.controller === "utility") this.#choose(e, job.seq);
    }
    s.clock = until;
  }
}
