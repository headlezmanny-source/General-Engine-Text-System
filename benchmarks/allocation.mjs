// Run under --trace-gc-nvp. Bound attribution to explicit marker intervals.
import { Foundation } from "../packages/core/foundation.ts";
import { writeSync } from "node:fs";
const raw = JSON.stringify({
  schema: 2,
  id: "alloc",
  modules: [
    {
      id: "m",
      version: "1",
      places: [{ id: "p" }],
      kinds: [
        {
          id: "a",
          initial: 1000,
          place: "m.p",
          control: "utility",
          fields: { n: 0 },
          actions: ["m.go"],
        },
      ],
      actions: [{ id: "go", duration: 1, effects: [["add", "actor.n", 1]] }],
    },
  ],
});
const w = await Foundation.open(raw, 42, undefined, 0);
w.advance(30);
function mark(stage) {
  global.gc();
  writeSync(
    1,
    "MARK " +
      JSON.stringify({
        stage,
        time: performance.now(),
        events: w.stats.events,
        memory: process.memoryUsage(),
        peakKiB: process.resourceUsage().maxRSS,
      }) +
      "\n",
  );
}
mark("warm");
for (let i = 1; i <= 4; i++) {
  w.advance(30 + 250 * i, 300000);
  mark("advance");
}
const save = w.save();
mark("save");
const copy = await Foundation.open(raw, 0, save, 0);
mark("load");
if (copy.save() !== save) throw Error("roundtrip");
