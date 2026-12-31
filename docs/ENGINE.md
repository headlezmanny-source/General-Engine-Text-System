# Authoring contract · v1

This document describes GENESIS v1. Start new FOUNDATION packages with [the v2 contract](AUTHORING_V2.md).

Start with [relay](../games/relay.json) or [Petri Dish](../games/petri-dish.json). JSON Schemas describe structural shape. The runtime additionally checks bounds, scopes, topology, uniqueness, references and pending job consistency. Only JSON is supported. Standard JSON.parse resolves repeated object member names to the last value. Define IDs in arrays, where duplicates are rejected.

| Section | Meaning |
| --- | --- |
| manifest, day, idle, spread | Stable package ID and version, title, introduction, integer ticks per day, retry delay and exclusive initial wake offset bound |
| attributes, world | Author-defined self or shared integer fields. int uses inclusive bounds and flag requires 0 through 1. Each scope supplies exactly its declared fields. |
| locations | Named directed graph with explicit outbound edge IDs |
| groups | Templates with count, initial place, self fields, ordered action IDs and utility, manual or passive binding |
| actions | ID, label, source locations (empty means any), optional adjacent destination, optional required number of peers, when, cost, duration, cooldown, effects, base, weights, text |
| rules | Unique ID, on action ID or wildcard, conditions and effects checked once in package order after action effects |

Conditions are a conjunction of triples such as `["charge","ge",2]`. Supported operators are eq, gt, ge, lt, le. The right operand is an integer or declared field ID. Effects use the same form with set, add or clamp. Clamp adds the value then clips to field bounds. Effects see earlier writes. Failing a strict bound rolls back the entire completion including prior rules and cancels movement. Start costs stay spent. Cooldown starts after the attempt. Preconditions and peer presence are sampled at start. There is no promise that a peer will remain until completion.

Utility is base plus the sum of field times weight, with the first eligible maximum in binding order winning. Costs are non-negative debits that must leave the field within bounds. NPC utility does not restrict a manual choice. Movement commits after successful effects. Rendered text can include {actor}, {place} and declared field names. Markup stays text. The trace links start to completion to subsequent choice with IDs and parents. A bounded log may omit older ancestors.

## Limits and errors

- Package 256 KiB, save 16 MiB. Maximum tree depth 16, node caps 30,000 and 1,500,000 respectively. Unsafe object keys and unknown properties are refused. IDs use an ASCII letter followed by at most 31 letters, digits, underscores or hyphens. No paths or external references are available inside the language.
- Up to 10,000 entities and queue entries, 32 groups, 64 locations, 40 attributes, 32 actions, 16 rules, 12 tests and 16 writes per list. A conservative expansion estimate reserves save space. Action duration and idle delay are at least one tick. The standard advance cap is 100,000 jobs per call, configurable from 1 to 1,000,000. Trace capacity is 0 to 512.
- Attribute magnitude is at most 10^12, weights at most 100 in magnitude. The worst score stays below 2^53. Clock and sequence counters reserve headroom below 10^13. Seed and PRNG are uint32. The LCG uses Math.imul with multiplier 1664525 and increment 1013904223. Its only current draw is one initial wake offset per autonomous actor. This is simulation randomness.
- Fault.code distinguishes JSON, SCHEMA, INVALID, INTENT, LIMIT and VERSION. CLI exits nonzero with a diagnostic. The player retains the active session on invalid import. Validating a complex untrusted input can still consume CPU and memory. The synchronous player can pause during a large step. The parser is not an OS isolation boundary.
- The save envelope contains engine/schema, package ID/version/hash, mode, clock, sequence, counters, PRNG, current rows, cooldowns and jobs. An action job is the pending action. Schema 0 is a synthetic migration fixture for adding the explicit exact mode, with all other v1 checks retained. Other incompatible schemas are rejected. Do not interpret this as support for any prior external save format.
