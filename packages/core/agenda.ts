import { z } from "zod";
import { check } from "./schema.ts";
export const tick = z.int().min(0).max(1e12);
export const Job2 = z.strictObject({
  id: tick.positive(),
  at: tick,
  owner: tick,
  target: tick,
  kind: z.enum(["event", "act", "wake"]),
  name: z.string().max(49),
  parent: tick,
  depth: z.int().min(0).max(8),
  repeat: z.boolean(),
});
export type Job = z.infer<typeof Job2>;
const order = { event: 0, act: 1, wake: 2 };
export function compareJobs(a: Job, b: Job) {
  return a.at - b.at || order[a.kind] - order[b.kind] || a.id - b.id;
}
function group(
  m: Map<number, Set<number>>,
  k: number,
  v: number,
  add: boolean,
) {
  if (!k) return;
  let g = m.get(k);
  if (add) {
    if (!g) m.set(k, (g = new Set()));
    g.add(v);
  } else if (g) {
    g.delete(v);
    if (!g.size) m.delete(k);
  }
}
// Dense heap with reverse membership for both ends of pending actions.
export class Agenda {
  #jobs: Job[] = [];
  #pos = new Map<number, number>();
  #owners = new Map<number, Set<number>>();
  #targets = new Map<number, Set<number>>();
  get size() {
    return this.#jobs.length;
  }
  peek() {
    return this.#jobs[0];
  }
  get(id: number) {
    const i = this.#pos.get(id);
    return i === undefined ? undefined : this.#jobs[i];
  }
  owned(id: number) {
    return Array.from(this.#owners.get(id) ?? []);
  }
  targeting(id: number) {
    return Array.from(this.#targets.get(id) ?? []);
  }
  snapshot() {
    return this.#jobs.slice().sort(compareJobs);
  }
  #set(i: number, j: Job) {
    this.#jobs[i] = j;
    this.#pos.set(j.id, i);
  }
  #place(i: number, j: Job) {
    const a = this.#jobs;
    if (i > 0 && compareJobs(a[(i - 1) >> 1], j) > 0) {
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (compareJobs(a[p], j) <= 0) break;
        this.#set(i, a[p]);
        i = p;
      }
    } else {
      while (2 * i + 1 < a.length) {
        let n = 2 * i + 1;
        if (n + 1 < a.length && compareJobs(a[n + 1], a[n]) < 0) n++;
        if (compareJobs(j, a[n]) <= 0) break;
        this.#set(i, a[n]);
        i = n;
      }
    }
    this.#set(i, j);
  }
  push(j: Job) {
    check(!this.#pos.has(j.id), "duplicate job");
    this.#place(this.size, j);
    group(this.#owners, j.owner, j.id, true);
    group(this.#targets, j.target, j.id, true);
  }
  cancel(id: number) {
    const i = this.#pos.get(id);
    if (i === undefined) return;
    const j = this.#jobs[i],
      last = this.#jobs.pop()!;
    this.#pos.delete(id);
    if (i < this.size) this.#place(i, last);
    group(this.#owners, j.owner, id, false);
    group(this.#targets, j.target, id, false);
    return j;
  }
}
