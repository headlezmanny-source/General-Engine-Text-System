# GETS · Phase 002 FOUNDATION

Candidate 0.2.0-rc.1. [Draft PR #2](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/2) stacks phase/002-foundation on phase/001-genesis at f6c41a7f17dc40b50d9711951fd0af82fd61935a. Both drafts remain open. No license change or release.

- [Chinese handover](reports/foundation/ACCEPTANCE.md) covers the implementation, operating limits and exact commands. The code checkpoint 5e6503f7e9be873831867ee47570fd6f2610b87d passed clean installation, type checking, lint, schema regeneration, 69 tests and 40 offline Chromium checkpoints. Follow-up 392937a added the controlled target-scoring experiment and its CI check. Check the draft for the latest hosted run.
- [GENESIS audit](reports/foundation/AUDIT.md) and [performance results](reports/foundation/PERFORMANCE.md) include two original, two compatibility and two expanded exact centuries. The 20% comparable-workload regression threshold passed locally. Device-specific performance remains open.
- Start new packages with the [author contract](docs/AUTHORING_V2.md) and [schemas](schemas). Keep legacy games and pending costs on their [original contract](docs/MIGRATION.md). See [decisions](decisions) and [pinned source review](research/FOUNDATION.md).
- Next review concerns crowded target selection, import memory, real-device exchange and independent content authors. [Presentation requirements](docs/PRESENTATION_BACKLOG.md) remain deferred.

## Historical GENESIS checkpoint

Candidate 0.1.0-rc.1, implementation branch phase/001-genesis. [Draft PR #1](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/1). The initial remote was empty. Main contains only the [documentation bootstrap](https://github.com/headlezmanny-source/General-Engine-Text-System/commit/3f973272cf7383279eaadbd6564d66696e878a39).

- Tested runtime, LAB, packages, browser and tests at 21ba4ae08ff8c9874d350b91d3bfc08da71b8d85. CI configuration at ec0ef47979a55eb3964032362a0ece813f4f2854. Subsequent review files include the static checks, evidence verifier, research and reports. The source snapshots were committed through the GitHub API with checked tree identities and fast-forward leases.
- Indexed B03 at 3dcf135a1a93dafdb6a0ac02efd117a6847c937a. Both century runs, including the initial miss, are in reports. [Measurement details](docs/PERFORMANCE.md) map local checkpoint identifiers to GitHub.
- [Acceptance record](reports/ACCEPTANCE.md) covers 47 local tests, two samples, 20 browser checkpoints, controlled perturbation and B01–B06. Check the PR for the current hosted-run status.
- Next checkpoint is isolated throughput and RSS replication, physical device work and license review. MIT remains a proposal. No release, automatic merge or native build.
