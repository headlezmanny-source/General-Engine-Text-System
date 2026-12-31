import { getHeapStatistics } from "node:v8";
import { appendFileSync } from "node:fs";
const collect = global.gc;
function sample() {
  const { heapUsed, heapTotal, external, arrayBuffers, rss } =
    process.memoryUsage();
  const { malloced_memory, total_physical_size } = getHeapStatistics();
  return {
    heapUsed,
    heapTotal,
    external,
    arrayBuffers,
    rss,
    malloced_memory,
    total_physical_size,
  };
}
global.gc = () => {
  const before = sample(),
    t = performance.now();
  collect();
  const gcMs = performance.now() - t,
    after = sample();
  appendFileSync(
    process.env.GC_OUT,
    JSON.stringify({
      before,
      after,
      gcMs,
      cpu: process.cpuUsage(),
      peakKiB: process.resourceUsage().maxRSS,
    }) + "\n",
  );
};
