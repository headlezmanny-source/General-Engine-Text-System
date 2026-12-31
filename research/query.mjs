// Run independently of GETS. Build indexes before timing.
import { World } from "miniplex";
import { createWorld, addEntity, addComponent, query } from "bitecs";
import os from "node:os";
const w = new World(),
  b = createWorld(),
  tag = {},
  m = new Map(),
  idx = new Set(),
  col = [];
for (let i = 0; i < 10000; i++) {
  const ent = { x: i, ...(i % 10 ? {} : { selected: true }) };
  w.add(ent);
  m.set(i, ent);
  const id = addEntity(b);
  col[id] = i;
  if (!(i % 10)) {
    idx.add(ent);
    addComponent(b, id, tag);
  }
}
const q = w.with("selected");
q.connect();
query(b, [tag]);
const runs = {};
for (const [name, f] of Object.entries({
  scan: () => {
    let s = 0;
    for (const e of m.values()) if (e.selected) s += e.x;
    return s;
  },
  set: () => {
    let s = 0;
    for (const e of idx) s += e.x;
    return s;
  },
  miniplex: () => {
    let s = 0;
    for (const e of q) s += e.x;
    return s;
  },
  bitecs: () => {
    let s = 0;
    for (const id of query(b, [tag])) s += col[id];
    return s;
  },
})) {
  const times = [];
  for (let r = 0; r < 6; r++) {
    let t = performance.now();
    for (let n = 0; n < 2000; n++) if (f() !== 4995000) throw Error(name);
    if (r) times.push(performance.now() - t);
  }
  runs[name] = times;
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      cpu: os.cpus()[0].model,
      platform: process.platform,
      ms: runs,
    },
    null,
    2,
  ),
);
