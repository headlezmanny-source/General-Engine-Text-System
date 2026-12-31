import { readFileSync } from "node:fs";
let events = [],
  markers = [];
for (const line of readFileSync(0, "utf8").split("\n")) {
  if (line.startsWith("MARK ")) {
    const x = JSON.parse(line.slice(5)),
      last = markers.at(-1),
      bytes = events.reduce((a, b) => a + b.allocated, 0);
    markers.push({
      ...x,
      allocatedBytes: bytes,
      bytesPerEvent:
        last && last.events !== x.events
          ? bytes / (x.events - last.events)
          : null,
      bytesPerMs: last ? bytes / (x.time - last.time) : null,
      eventsGC: events,
    });
    events = [];
  } else if (line.includes("allocated=")) {
    const [pause, gc, allocated] = ["pause", "gc", "allocated"].map(
      (k) => line.match(new RegExp(" " + k + "=([^ ]+)"))[1],
    );
    events.push({ pause: Number(pause), gc, allocated: Number(allocated) });
  }
}
if (markers.length !== 7 || !markers[1].allocatedBytes)
  throw Error("expected Node 24 NVP trace");
console.log(JSON.stringify(markers, null, 2));
