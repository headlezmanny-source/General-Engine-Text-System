# Performance contract and reproduction

This is the historical GENESIS record. See the [FOUNDATION runs and reproduction scripts](../reports/foundation/PERFORMANCE.md) for the repeated same-host comparison.

Measured with Node 24.24.0 using native TypeScript, Linux x64 6.18.64, AMD EPYC 9V74 model string, 9 visible threads and 10,451,402,752 visible RAM bytes. These are environment readings on a shared host. CPU reservations, physical machine capacity and clock stability were not established. Node old-space ceiling 512 MiB. Absolute RSS is measured independently. No wall-time batching, aggregation, worker partitioning or LOD affects simulated actions.

Run from the checkout root after npm ci. POSIX examples use a fresh output path. The harness writes progress on each measured horizon, prints a complete JSON object to stdout and reports progress on stderr.

```sh
npm run bench -- fast
BENCH_OUT=matrix-run.json node --max-old-space-size=512 --expose-gc benchmarks/run.mjs matrix 300
BENCH_OUT=century-run.json node --max-old-space-size=512 --expose-gc benchmarks/run.mjs longitudinal 600
node packages/lab/cli.mjs report century-run.json
node benchmarks/check.mjs
```

The final check verifies the stored report pairs and runs a fresh uninterrupted B06, including all five intermediate hashes. The CLI report summarizes a measurement file. Outside Git, provide GETS_COMMIT explicitly. The checked-in matrix used the verified remote code SHA. The century JSON files identify local test commits. Trees were checked for exact equality during upload.

| Local measured revision | Equivalent GitHub commit | Scope |
| --- | --- | --- |
| 2e565ebac62f48fd23c29627135e3d59ab4d6f4b | [e5a16c6](https://github.com/headlezmanny-source/General-Engine-Text-System/commit/e5a16c65136244dfab24220f3c46013958b503d3) | First B03 |
| b74555ad356794e2b20cab215b427c378c81d35b | [3dcf135](https://github.com/headlezmanny-source/General-Engine-Text-System/commit/3dcf135a1a93dafdb6a0ac02efd117a6847c937a) | Indexed B03 |
| 9d127cd8655b48547075b8aaeef62b7544126cb3 | [ec0ef47](https://github.com/headlezmanny-source/General-Engine-Text-System/commit/ec0ef47979a55eb3964032362a0ece813f4f2854) | Matrix, unchanged measured kernel and harness |

## Sampling

Petri Dish, seed 42, 24 ticks per day, 365 days per year, one inactive manual slot included in each population. Initial state is reconstructed after a separate 30-day warmup. Each B03 build ran one continuous century with a 600 s suite budget. Every horizon uses the last 150 simulated days split into five consecutive 30-day windows. These are within-run samples, not independent host replications. The budget is checked between days or subwindows. An incomplete target or over 20% endpoint loss returns nonzero. Save/load and digest checks are outside throughput timers. Whole-run elapsedMs starts after warmup and reset, including checkpoints.

An event is a dispatched queue job including its synchronous rule and choice work. At each horizon the outer events field is cumulative. Inner events are window counts. Aggregate rate is the sum of inner jobs divided by total measured seconds. Latencies p50/p95/p99 are nearest-rank milliseconds for a one-day advance in each subwindow. Heap and RSS are sampled after requested GC before serialization. Load includes content validation and rebuilding indexes. Memory includes runtime and harness overhead. Retained storage includes the current attributes, at most one queued job per entity and bounded cooldowns. Report files are separate from simulation history.

| Indexed year | Window jobs | Days/s | Jobs/s | Subwindow range in thousands/s | Heap MiB | RSS MiB | Save bytes | Save/load ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 343680 | 179.83 | 412017 | 341–558 | 14.65 | 86.93 | 206846 | 5.67 / 60.67 |
| 10 | 343487 | 198.31 | 454110 | 393–553 | 15.46 | 137.48 | 208564 | 3.56 / 28.81 |
| 50 | 342965 | 198.11 | 452961 | 395–539 | 15.49 | 201.06 | 210738 | 5.19 / 30.56 |
| 100 | 343004 | 187.53 | 428824 | 334–591 | 14.91 | 202.11 | 214187 | 5.07 / 20.46 |

[First B03](../reports/initial-long.json) completed in 280.89 s and failed the endpoint gate at 25.88% loss. [Indexed B03](../reports/long.json) completed in 187.34 s with a 4.08% endpoint gain and exactly the same authoritative hashes at all four checkpoints. Both used the same exact semantics, 999 jobs retained, trace capacity zero and 83,465,060 dispatched jobs. Timing spread is substantial, so these figures support a workload-specific gate only. They do not isolate the contribution of each optimization.

The indexed save grew 7,341 bytes (3.55%). Its live record counts remained fixed while decimal values such as time, counters and sequence IDs acquired digits. Heap ended within 0.3 MiB of the first sample. RSS rose from 86.93 to 202.11 MiB, with about 1 MiB of change between years 50 and 100. The measurements do not establish the allocator cause or guarantee a future plateau. Keep RSS under review on isolated hardware. No claim of constant memory for arbitrary packages.

## Matrix and ceilings

[Raw matrix](../reports/matrix.json) runs sequentially with a shared 300 second budget. Old-space, queue and input limits are in force. Up to 10,000 queue entries are permitted and unbounded logs are disabled. B01 and B06 use 96 trace records. B02, B03 and B04 use zero. B05 pairs zero with 96. At 1,000 entities in B05 the ring cost about 0.14 MiB of observed post-GC heap difference and reduced throughput. Use zero for headless throughput and enable traces for diagnosis. No trace records enter saves.

| Case | Real work and outcome |
| --- | --- |
| B01 | 30 entities × 30 days, 1,968 jobs, 6,131 save bytes |
| B02 | 1,000 × 365 days, 834,239 jobs, 354,597 jobs/s in measured windows, hash equals B03 year 1 |
| B04 | 10,000 × 30 days, 681,113 jobs, 9,999 queued, 2,045,646 save bytes, about 376 ms load |
| B05 | Separate fixed populations 30 / 300 / 1,000 × 60 days, 6,163 / 59,675 / 200,575 save bytes. Each pair has equal hashes and save sizes across trace settings. This isolates population scaling, without births or deaths inside one run. |
| B06 | 1,000 × 150 days, reload every 30 days and continue from the loaded instance, 343,204 total jobs. All five digests match the uninterrupted control. |

The workload budgets leave room for the observed checkpoints. The 512 MiB flag limits V8 old space only. Logging 96 decisions can cost much more in larger authored rulesets. No mandatory device performance guarantee is implied.
