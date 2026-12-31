# ADR 0005 · One authority and cold identity

ANIMA uses a separately versioned author envelope and the existing v2 catalog, journal, graph and indexed queue. Compile response rules into bounded action transactions. The extension can grant a binding without introducing a circular dependency in the original kind. Single-profile composition avoids inheritance searches. Declarative guards are limited to conjunctions of typed comparisons during creation. Versioning isolates new scan order from existing saves.

Immutable identity is keyed by monotonically assigned ID. Initial ordinals reconstruct from the frozen catalog and independent seed streams. A cursor advances only on an autonomous decision. Saving cursors avoids phase locking to a simulation tick. Rows are validated once into a private world with an optional host yield. Only the completed promise transfers ownership. Profile limits bound work but offer no time guarantee.

Costs include regenerating identity on load, synchronously materializing JSON, and an extra counter per autonomous participant. No attempt to preserve identity across reordered content or to transfer control across hosts concurrently. Untrusted modules have no executable hooks. Compare [source review](../research/ANIMA.md), [NEXUS](../docs/NEXUS.md) and the [implementation plan](../docs/ANIMA_PLAN.md).
