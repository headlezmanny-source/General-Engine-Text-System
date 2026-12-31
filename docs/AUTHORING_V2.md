# Creating a FOUNDATION package

Use Node 24, run `npm ci --ignore-scripts`, then work from the repository root. No compiler is required to run a JSON world under LAB. Use `npm run build` once to produce the offline player. Select 载入游戏包 for a bundle, then 读档 for its corresponding save. Legacy content has a [separate contract](ENGINE.md).

## A running example

```sh
node packages/lab/cli.mjs scaffold local.json
node packages/lab/cli.mjs validate local.json
node packages/lab/cli.mjs run local.json --days 2
node packages/lab/cli.mjs explain local.json --rule clock.tick
```

The starter increments a shared counter once per tick. Two default days give 48. A compact package with a selectable action is shown below.

```json
{
  "schema": 2, "id": "sample",
  "modules": [{
    "id": "yard", "version": "1",
    "places": [{"id":"site"}],
    "kinds": [
      {"id":"inspector","place":"yard.site","control":"manual","initial":1,"actions":["yard.check"]},
      {"id":"part","place":"yard.site","initial":2,"fields":{"done":0}}
    ],
    "actions": [{
      "id":"check","label":"Inspect","duration":2,"target":"yard.part",
      "when":["==","target.done",0],
      "effects":[["set","target.done",1]]
    }]
  }]
}
```

Save this as sample.json. Use `node packages/lab/cli.mjs run sample.json --intent 1=yard.check@2 --days 1 --save result.json`. Inspect with `node packages/lab/cli.mjs inspect sample.json --actor 2 --load result.json`. Entity 2 should have done equal to 1. Output paths must be fresh. To automate this actor change control to utility. Existing saves then require their original content.

## Package and module rules

The [package schema](../schemas/package-v2.json) accepts one JSON object. schema is 2. id is a short name. day, idle and spread default to 24, 6 and 12 ticks. The profile defaults to standard. The modules array contains [module objects](../schemas/module-v2.json) with id and exact version string. All other tables are optional. Names begin with an ASCII letter, use letters, digits or underscores, and have at most 24 characters. Avoid the reserved scopes actor, target, world, location and local as module names, and never use object prototype keys.

Declare local IDs, reference them as module.id everywhere, including within the same module. Each direct external reference needs a matching entry such as `"needs":{"goods":"1"}`. Dependencies load before consumers, with sorted namespace traversal. Duplicate IDs within a namespace and table, conflicting world fields, repeated component fields, missing versions and dependency cycles are errors. Each module may use a different table for the same short name. Use distinct names for actions and events so explain is unambiguous. Shared world fields occupy one global keyspace. They do not enforce module access control. Author order inside each table matters. Default expansion and sorted object keys make module input order and JSON whitespace irrelevant to the content digest.

Supply a root bundle followed by separately authored raw modules to compose. No includes are resolved from JSON itself.

```sh
node packages/lab/cli.mjs compose root.json addon.json --save composed.json
node packages/lab/cli.mjs validate composed.json
node packages/lab/cli.mjs run composed.json --seed 42 --days 30 --set 5:rate:1
```

The optional set argument updates an existing world field at a relative day boundary. For example the hospital uses batch. CLI run advances through the selected days, exports a snapshot with --save, accepts a prior snapshot with --load and prints metrics plus a trace sample. CSV is available with --format csv. Use --trace 0 for throughput. Population override in LAB applies only to the original GENESIS fixture layout. Change initial in v2 content instead.

## Data tables

| Table | Fields and semantics |
| --- | --- |
| world | Shared integer key/value record. |
| places | id, optional fields and directed exits to qualified places. |
| components | id, fields. Components supply reusable integer defaults when listed by using. |
| kinds | id, place, optional initial count, fields, using, control, actions, capacity, stock and slots. Defaults are zero instances, passive control, no inventory space. Control is passive, manual or utility. |
| items | id, optional unique flag and slot name. A unique object is serialised individually. A stack has no serial. |
| relations | id, fields, optional directed (default true) and limit (default 128). One edge per endpoint pair per type. A directed limit applies to outgoing edges, an undirected limit to each endpoint. Self edges are invalid. |
| actions | id, duration, effects. Optional target kind, at place, when, score, priority, inertia, cooldown and label. Omit target for untargeted work. |
| events | id and effects. Optional start and every in positive ticks, when, or on subscription with optional filter. Every requires start. Unscheduled named events may be emitted by other rules. |

Stable numeric IDs increase in resolved kind order. Runtime spawn allocates the next ID. A removed ID is never reused. Initialization does not fire create subscriptions. A container is a flat inventory attached to an entity. Capacity counts units. A unique definition may appear once per owner. Serial numbers follow transfers. Items cannot themselves own items, which rules out cycles. Equipped objects must be unequipped before transfer or consumption. Removal requires an empty bag. Explicit take or transfer grants the author control over disposal.

## Expressions

Use a literal integer, a scoped field string or a prefix array. Integer range is −1,000,000,000 through 1,000,000,000 including intermediate arithmetic. Zero is false, nonzero is true. Comparisons return 0 or 1. Overflow rejects the calculation. No floats, division, arbitrary functions, string interpolation or unbounded loops.

| Expression | Meaning |
| --- | --- |
| actor.n, target.n, location.n, world.n, local.n | Read a declared field. Location is the actor's starting location. A local is bound in this effect list only. |
| [op, a, b] | Choose +, -, *, min, max, ==, !=, <, >, <=, >=, and or or. Boolean operators short-circuit. |
| ["not", x] | Negation |
| ["qty", side, item] or ["equipped", side, item] | Unit count or equipped flag. Side is actor or target. |
| ["linked", relation, 0] or ["edge", relation, field] | Actor-to-target edge existence or field. Absent edge reads zero. |

Expressions are at most eight nested levels with a combined instruction and expression node cap of 192 per rule. The outer JSON tree also has a depth cap of 16. Static validation covers direct references, world fields, bound action fields and lexical locals. Event owner availability and actual place fields can depend on dispatch. Missing live values cause a diagnostic rollback. Inspect failures and rejected decision counts.

## Effect arrays

Effects are arrays of instructions. Execute them in order. Earlier scalar writes are visible to later instructions. Moves, creation, removal and posting are staged until successful completion. An invalid write, insufficient stock, stale guard, missing endpoint, failed assertion, exhausted budget or invalid graph mutation rejects the whole transaction. The clock, failure count and retry feedback still advance.

| Instruction | Operation |
| --- | --- |
| ["let", name, expr] | Define a top-level local once. Refer to local.name later. |
| ["if", expr, instructions], ["assert", expr] | Run the nested list when true, or require truth. |
| ["add", field, expr], ["set", field, expr] | Modify an existing writable field. |
| ["give", side, item, n], ["take", side, item, n] | Explicit creation or destruction of positive units. |
| ["transfer", from, to, item, n] | Move all requested units or fail. |
| ["equip", side, item], ["unequip", side, item] | Change a unique object's declared equipment slot. |
| ["link", type], ["unlink", type], ["adjust", type, field, delta] | Insert default edge, remove it, or increment an existing edge field. |
| ["move", side, place] | Follow an exit. At most one destination per side. |
| ["spawn", kind], ["remove", side] | One spawn and one removal maximum in a transaction. |
| ["emit", event, delay] | Post the named event with positive delay and inherited owner. |

## Scheduling and decision making

At the same tick run independent events first, then actions, then wakes, with ascending job IDs within each group. A completion and its next autonomous choice form one dispatch. Subscriptions run one tick later. Use on=create or delete with a kind filter and on=finish with an action filter. Create binds the new actor, delete runs without an owner, finish binds the surviving actor. World timers have no owner. Events have no target. Explicit emit depth is bounded at eight, including subscription hops. Recurrences receive a fresh depth each period. Deleting an entity cancels its owned events and dependent actions, unlinks all incident edges and reschedules affected autonomous actors.

Target selection uses the first 16 (small) or 64 (standard) IDs of the matching kind at the actor's place before filtering. This prefix is part of the authored semantics. Partition large groups into distinct places or kinds to prevent starvation. Manual intents can address a specific eligible co-located target directly. All controllers use the same start and completion guards. One pending action per actor. An eligible utility choice maximizes priority, then score plus repeated-action inertia and active goal bonus minus one for the last failed action. Equal scores keep authored binding order and then lower target ID. Failure enforces at least idle ticks of cooldown. Without an offer, utility actors retry after idle ticks. No global rescoring after every write.

Use Foundation.open(raw, seed, save, trace) for v2 and openWorld from packages/core/runtime.ts for format selection. Public methods include inspect(id), list(limit), query(kind, place), neighbors(id), intent(id, key, target), options(id), goal(id, key, ttl, bonus), schedule(event, delay, owner), cancel(jobID), intervene(field, value), advance(absoluteTick, budget), history(), snapshot(), save() and asynchronous fingerprint(). Schedule returns a cancellable job ID. A recurring occurrence has a new ID, cancel the current queued job to stop the series. A job-budget exception leaves a valid prefix. Resume at the same absolute tick.

## Limits and boundaries

| Profile | Entities | Jobs | Edges | Modules | Definitions |
| --- | ---: | ---: | ---: | ---: | ---: |
| small | 256 | 1,024 | 2,048 | 16 | 256 |
| standard | 10,000 | 20,000 | 20,000 | 128 | 2,048 |

Content is limited to 1 MiB, 90,000 nodes, 512 rows per module table, 24 entity fields and 24 action bindings per kind. Maximum 16 distinct stacks, 8 equipment slots, 8 fields per relation and 256 incident edges per entity. The save input limit is 64 MiB and 2.2 million nodes. Profiles bound snapshot expansion, per-choice work, cleanup and ingestion. Trace capacity is 0–512 records. Default advance budget is 100,000 dispatches and maximum is one million. These are safety limits, not target hardware recommendations. Use the CLI for large work.

See [settlement](../games/foundation/settlement.json), [hospital](../games/foundation/hospital.json) and [expedition](../games/foundation/expedition.json) for examples of exchange, assignment and travel.
