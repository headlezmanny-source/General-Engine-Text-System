# ADR 0003 · Two exact contracts and a bounded author language

Status · implemented in the 0.2.0-rc.1 candidate. Evidence in [the test matrix](../reports/foundation/ACCEPTANCE.md).

## Context

GENESIS uses template ordinals, paid start reservations and synchronous completion rules. A mutable population and targeted completion guards change the meaning of all three. Reusing a v1 pending reservation under completion-time charging can duplicate costs. Existing long runs need a stable performance control.

## Choice

Route by package version through packages/core/runtime.ts. Keep the v1 execution path, with a reusable journal when tracing is off. Give v2 its own state contract and scheduler. Share validation helpers, the integer PRNG, canonical digest, absolute clock model and both hosts. No plugin callbacks. Select by explicit version, never by trial import. See [migration](../docs/MIGRATION.md). This incurs maintenance of two engines. Retiring v1 would require explicit owner review and content-specific migration evidence.

## V2 invariants and costs

- Compile dependencies in sorted depth-first order. Qualified IDs require direct dependencies. Tables and field shapes are validated up front. Components supply initial field defaults. JSON Schema describes the structure, LAB verifies references and budgets. The expression interpreter only executes checked instructions over five scopes. Arithmetic is bounded to exact integers. No general loops or application callbacks.
- Map live IDs to rows. The (kind, place) bucket is a sorted ID array. Insert searches in logarithmic time, moving or removing costs up to the bucket length. Lookup and the first K candidate evaluations avoid world scans. K is a visible rule for utility selection. The upper bound per choice is 24 bindings times 64 candidates times the expression budget, potentially expensive for dense packages. The public query returns a copy of the selected bucket. Explicit intents address one live ID.
- A dense heap orders time, class, then job ID. Position and two reverse membership indexes allow O(log Q) removal. Delete cancels dependent jobs in stable order and clears the incident edge set. E edges use O(E) graph storage. Insert checks local degree up to 256. Neighborhood results sort the incident keys in O(d log d). Unrelated pairs never materialize. Save sorts work and edges and copies all live state. Schema validation runs again on restore.
- Eligibility at start and commit. Scalar, stack and graph effects have reverse undo entries. Moves, ID allocation, removal, birth and event posting wait for preflight. Serialize a single dispatch without yielding. A stale target invalidates the action. A rejected completion records failure and retry feedback. The clock and dispatch count advance. No replay log is required for restoring the state.
- Idle utility retains the GENESIS score-and-select strategy. Compare priority, then context score with optional goal and inertia, then binding order and ascending target ID. No lookahead. Repeated same-stock contention in the paired fixture motivates a future comparison with explicit reservations or a different tie policy. There is no measured case for paying a search cost on every decision. No planner speedup is claimed.

## Boundaries

Profiles cap active state and each call. A tick can still involve a large finite amount of work. Monitor budgets on low-memory hosts. The trace is a bounded explanation with parent IDs. It is absent from the save. A parent may already have aged out. Replay requires the content, the starting seed or state, and the ordered external commands. See [implementation comparisons](../research/FOUNDATION.md).
