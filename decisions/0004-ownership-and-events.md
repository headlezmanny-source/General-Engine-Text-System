# ADR 0004 · Ownership and event lifetime

Status · implemented in 0.2.0-rc.1.

Attach one flat inventory to each holder. A holder can represent a character, store or fixed container. Count capacity by units. A stack is fungible and has no serial. An individual object has a monotonic serial and an optional authored slot. A holder can carry at most one instance of each unique definition. Items cannot hold items. A holder with inventory must explicitly consume or transfer it before deletion. This prevents implicit destruction, duplicate serials and containment cycles. Abstract ownership roles can independently use the relationship graph. These game-defined links never override the inventory owner.

For scheduling, independent events precede actions, followed by wakes. Equal classes use the lower job ID. Recurrence generates a fresh job from the scheduled deadline. An action immediately selects its owner's next job. Subscriptions and emits have positive delay. Create binds a fresh owner, delete has no actor, finish follows a surviving actor. A post tied to a removed owner is discarded. Ordered cancellation can reschedule an affected utility actor one tick later. The depth cap limits a causal chain, the job cap limits simultaneous work and the advance budget limits throughput per call. An authored recurrence can intentionally run forever across calls.

Consequences include the absence of nested bags, multi-item equipment, general target passing to events and instant broadcast. These require independent ownership or scheduling decisions and new replay vectors. Compare [authority](0003-foundation.md) and [author contract](../docs/AUTHORING_V2.md).
