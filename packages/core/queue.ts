import { check, type Job, MAX } from "./schema.ts";
export function compare(a: Job, b: Job) {
  return a.at - b.at || a.priority - b.priority || a.seq - b.seq;
}
export class Queue {
  #heap: Job[] = [];
  get size() {
    return this.#heap.length;
  }
  peek() {
    return this.#heap[0];
  }
  snapshot() {
    return this.#heap.slice().sort(compare);
  }
  push(job: Job) {
    const a = this.#heap;
    check(a.length < MAX, "queue capacity", "LIMIT");
    let i = a.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (compare(a[p], job) <= 0) break;
      a[i] = a[p];
      i = p;
    }
    a[i] = job;
  }
  pop() {
    const a = this.#heap,
      first = a[0],
      tail = a.pop();
    if (a.length && tail) {
      let i = 0;
      while (2 * i + 1 < a.length) {
        let j = 2 * i + 1;
        if (j + 1 < a.length && compare(a[j + 1], a[j]) < 0) j++;
        if (compare(tail, a[j]) <= 0) break;
        a[i] = a[j];
        i = j;
      }
      a[i] = tail;
    }
    return first;
  }
  // Cancellation is a cold path. Rebuild without retaining tombstones.
  cancel(seq: number) {
    const jobs = this.#heap.filter((j) => j.seq !== seq);
    if (jobs.length === this.size) return false;
    this.#heap = [];
    for (const j of jobs) this.push(j);
    return true;
  }
}
export function next(s: number) {
  return (Math.imul(1664525, s) + 1013904223) >>> 0;
}
