# Source reconnaissance

Pinned default-branch revisions inspected through the GitHub contents API before implementing the baseline. Paths below link to the exact revisions. Reading a repository and running a published package are separate activities. No upstream repository was built. No upstream source was pasted into the engine.

### [ShiJbey/neighborly](https://github.com/ShiJbey/neighborly)

[1303cee0b8c404b1e3cf439e5c1a4b74d5e4ffe3](https://github.com/ShiJbey/neighborly/tree/1303cee0b8c404b1e3cf439e5c1a4b74d5e4ffe3) · [LICENSE](https://github.com/ShiJbey/neighborly/blob/1303cee0b8c404b1e3cf439e5c1a4b74d5e4ffe3/LICENSE) · [src/neighborly/ecs.py](https://github.com/ShiJbey/neighborly/blob/1303cee0b8c404b1e3cf439e5c1a4b74d5e4ffe3/src/neighborly/ecs.py)

MIT. GameObjectManager uses esper and deferred cleanup, while EventManager dispatches listeners separately. Useful separation. Python runtime plus esper, Polars, Pydantic and other dependencies in pyproject.toml do not suit a single browser file. Inspiration only. The manifest mentions LICENSE.md, the inspected file is LICENSE.

### [NateTheGreatt/bitECS](https://github.com/NateTheGreatt/bitECS)

[1585cdb4ae9a6586aef5e4d9d30d7039e22cd543](https://github.com/NateTheGreatt/bitECS/tree/1585cdb4ae9a6586aef5e4d9d30d7039e22cd543) · [LICENSE](https://github.com/NateTheGreatt/bitECS/blob/1585cdb4ae9a6586aef5e4d9d30d7039e22cd543/LICENSE) · [src/core/Query.ts](https://github.com/NateTheGreatt/bitECS/blob/1585cdb4ae9a6586aef5e4d9d30d7039e22cd543/src/core/Query.ts)

MPL-2.0. registerQuery, queryHash, observable hooks and commitRemovals support cached component terms and deferred removal. No production dependencies in package.json. Suitable for JS hosts, but requires mapping schema fields, stable IDs and snapshot semantics. Compared the 0.4.0 npm build only, no runtime adoption or source reuse.

### [hmans/miniplex](https://github.com/hmans/miniplex)

[7d1ff8fd499a465225e45fbd896a746dcd18ffb0](https://github.com/hmans/miniplex/tree/7d1ff8fd499a465225e45fbd896a746dcd18ffb0) · [LICENSE.md](https://github.com/hmans/miniplex/blob/7d1ff8fd499a465225e45fbd896a746dcd18ffb0/LICENSE.md) · [packages/core/src/core.ts](https://github.com/hmans/miniplex/blob/7d1ff8fd499a465225e45fbd896a746dcd18ffb0/packages/core/src/core.ts)

MIT. World.reindex and Query.connect maintain membership as component sets change. Object-friendly in JS hosts. Predicate changes still need notification. packages/core/package.json includes @hmans/id, @hmans/queue and @miniplex/bucket. Executed 2.0.0 npm build for comparison only. Defer until dynamic composition matters.

### [inkle/ink](https://github.com/inkle/ink)

[4011b8c0a01828c61dd2331613c1038a3a5f294b](https://github.com/inkle/ink/tree/4011b8c0a01828c61dd2331613c1038a3a5f294b) · [LICENSE.txt](https://github.com/inkle/ink/blob/4011b8c0a01828c61dd2331613c1038a3a5f294b/LICENSE.txt) · [ink-engine-runtime/StoryState.cs](https://github.com/inkle/ink/blob/4011b8c0a01828c61dd2331613c1038a3a5f294b/ink-engine-runtime/StoryState.cs)

MIT. StoryState.WriteJson and LoadJsonObj include save version, flows, turn indices, evaluation stack and story seed. Useful model for version boundaries. Adding a C# VM and compiled story workflow to the browser would create a second authority. Inspiration only.

### [y-lohse/inkjs](https://github.com/y-lohse/inkjs)

[2365d0b2869dcc080b6370d00f8ef352b645ebbc](https://github.com/y-lohse/inkjs/tree/2365d0b2869dcc080b6370d00f8ef352b645ebbc) · [LICENSE.md](https://github.com/y-lohse/inkjs/blob/2365d0b2869dcc080b6370d00f8ef352b645ebbc/LICENSE.md) · [src/engine/StoryState.ts](https://github.com/y-lohse/inkjs/blob/2365d0b2869dcc080b6370d00f8ef352b645ebbc/src/engine/StoryState.ts)

MIT. WriteJson and LoadJsonObj mirror narrative flows, visit counts and save compatibility checks. The JS port fits browsers and has no production dependencies in package.json, but brings the story stack and separate semantics. Defer as an optional presentation adapter.

### [ondras/rot.js](https://github.com/ondras/rot.js)

[46782e248c2db9d379a5e4f13bb8323f18dff04b](https://github.com/ondras/rot.js/tree/46782e248c2db9d379a5e4f13bb8323f18dff04b) · [license.txt](https://github.com/ondras/rot.js/blob/46782e248c2db9d379a5e4f13bb8323f18dff04b/license.txt) · [src/eventqueue.ts](https://github.com/ondras/rot.js/blob/46782e248c2db9d379a5e4f13bb8323f18dff04b/src/eventqueue.ts)

BSD-3-Clause terms. EventQueue.get pops from a MinHeap and shifts the other keys when time advances. src/scheduler/scheduler.ts Scheduler.next delegates to that queue. Browser-friendly with no declared production dependencies. We want absolute deadlines, priorities, stable IDs and resumable snapshots. Independent heap implementation.

### [dubzzz/fast-check](https://github.com/dubzzz/fast-check)

[9ea4ff8f5b45b7db23839a09c0cd14f2f5c4405c](https://github.com/dubzzz/fast-check/tree/9ea4ff8f5b45b7db23839a09c0cd14f2f5c4405c) · [LICENSE](https://github.com/dubzzz/fast-check/blob/9ea4ff8f5b45b7db23839a09c0cd14f2f5c4405c/LICENSE) · [packages/fast-check/src/check/property/Property.ts](https://github.com/dubzzz/fast-check/blob/9ea4ff8f5b45b7db23839a09c0cd14f2f5c4405c/packages/fast-check/src/check/property/Property.ts)

MIT. property wraps tuple arbitraries for shrinking. packages/fast-check/src/fast-check.ts exports assert. This 5.0.1 source combines async and sync predicates and the package uses pure-rand 8. Tests run the separately pinned 4.3.0 npm build with its established asyncProperty API and pure-rand 7. No player dependency.

## Small query comparison

Recreate in an empty scratch directory with a copy of query.mjs and run

```sh
npm install --ignore-scripts --no-audit --no-fund bitecs@0.4.0 miniplex@2.0.0
node query.mjs
```

[Raw data](query.json) records Node 24.24.0 on Linux x64, AMD EPYC 9V74. Construct 10,000 entities, select one in ten and sum the same 1,000 fields 2,000 times. Discard one warmup, use five repeats. Median milliseconds were 108.71 scanning Map, 8.30 iterating a direct Set, 27.70 for Miniplex and 35.94 for bitECS. All sums were checked. Different object layouts, query call overhead, fixed execution order and one host limit the inference. Build, mutation and removal were outside the timers. This justified testing a small direct index. B03 subsequently motivated dense, swap-removed buckets for changing locations. No claim that one ECS is generally faster.

Quest Viva, Emuera and speculative leads remain outside this bounded comparison. No dependency decision relies on them.
