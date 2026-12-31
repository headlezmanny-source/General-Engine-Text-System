# Architecture and API

FOUNDATION routes packages through [runtime.ts](../packages/core/runtime.ts). Read [ADR 0003](../decisions/0003-foundation.md), [ADR 0004](../decisions/0004-ownership-and-events.md) and the [v2 API](AUTHORING_V2.md) for its second execution contract.

## GENESIS v1

The authority is packages/core. schema.ts performs input checks, queue.ts manages deadlines and engine.ts owns mutable state. packages/lab and packages/player exchange only text, intents, copies and time requests with that authority. Build-time esbuild includes local assets and the Zod notice in one file. The player uses text nodes, a hashed inline script and a default-deny resource policy. File selection and downloads are user actions. There is no automatic persistence or telemetry.

```js
import { Engine } from './packages/core/engine.ts'
import { sample } from './packages/lab/load.mjs'
const raw = sample('petri-dish')
const world = await Engine.open(raw, 42)
world.intent('you:1', 'goFarm')
world.advance(4)
const resumed = await Engine.open(raw, 0, world.save())
resumed.advance(8)
console.log(resumed.at('farm'), resumed.history(), await resumed.fingerprint())
```

- Engine.open(raw, seed, optionalSave, traceCapacity) validates a new instance before adoption. The save provides seed, PRNG and exact future work on resume. Defaults are 42 and 96 trace records.
- time, day, hash and stats expose the clock, ticks per day, package digest and copied metrics. inspect(id), at(place), options(id), history() and snapshot() return detached views. Entity identity is group ID plus a colon and one-based ordinal.
- intent(id, action) uses the same eligibility and start transaction as autonomous scheduling. It can override a scheduled wakeup, never an in-flight action. The caller selects which actor it controls. This is an offline simulation, with no remote authorization boundary.
- advance(absoluteTick, budget) includes jobs at the endpoint. Equal time uses completion before wake, then increasing sequence. A completion and its owner's next decision form a single dispatch. Same-tick agents therefore observe earlier reservations. On budget exhaustion the engine throws LIMIT before removing the next job. The completed prefix is valid and can resume at the same target. There is no recursive emission.
- intervene(worldKey, value) is a trusted LAB command for bounded world changes. It expedites sleeping agents. Busy agents reevaluate at completion. A controller with no action normally retries at the idle deadline. Ordinary shared writes are visible at the next decision, without broadcast interrupts. No scores or live eligibility decisions are cached.
- save() is JSON. fingerprint() uses SHA-256 of recursively key-sorted JSON, preserving array order and the sorted pending queue. Raw key order can change through validation. No history, indexes, sampled timers or wall time enter the hash. Reproduction assumes the same engine, validated content, seed, mode and external command order. There is no authentication or proof that a save was earned through play.

## Cost model

Map lookup by ID, dense arrays per location and a reverse slot per actor support swap removal. Public listings sort a copy. Controller topology is cached by group and origin. The heap has one job at most per actor. Usual insertion/removal is logarithmic in live jobs. Cold cancellation and intervention can rebuild the queue. No agent pairs or history scans enter a decision. Trigger tables are bounded and derived per action. State scales with current entities, authored data, per-action cooldown slots and pending jobs. Traces use a circular buffer. Rebuilding indexes from validated rows restores semantics without carrying dead allocations.

See [baseline](../decisions/0001-baseline.md) and [time and state](../decisions/0002-time-and-state.md).
