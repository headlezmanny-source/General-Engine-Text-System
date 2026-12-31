# GENESIS · candidate acceptance record

The implementation is suitable for review. Local tests and the indexed performance gate passed on the recorded environment. No release or blanket device compatibility is asserted. [Project state](../PROJECT_STATE.md) lists the tested commits. The initial performance miss is preserved.

| Gate | Status | Evidence and boundary |
| --- | --- | --- |
| Source reconnaissance | PASS | [Seven pinned projects, licenses and decisions](../research/README.md), two npm ECS builds measured |
| Installation, build and checks | PASS | Node 24.24.0, npm 11.21.3. Fresh archived source, npm ci --ignore-scripts --offline --no-audit --no-fund with populated cache, npm run typecheck, npm run lint, npm run build. Regenerated schemas matched. Two builds produced identical 310,810 byte HTML. Lint covers syntax, architecture constraints and formatting. Type checking covers the TS kernel. |
| Kernel, schema, scheduling, action path, limits | PASS | [47/47 tests](tests.txt) via npm test, including three fast-check groups of 100 trials, seed 314159. On failure the test runner reports the seed, replay path and shrunk example. No failing generated seed. |
| Hostile content and saves | PASS | Cases include invalid operators, script fields, path-like IDs, unsafe object keys, depth, byte and population limits, missing references, malformed jobs, version mismatch and budget exhaustion. This is bounded test coverage. |
| Determinism and saves | PASS | [LAB verify](verify.jsonl) compares both worlds at ticks 240, 720, 2160 against a resume from 240. [B06](matrix.json) exercises five save cycles. Synthetic v0 migration tested. |
| Offline player | PASS | [Chromium 141.0.7390.0 results](browser.json) via CHROME=/tmp/chromium node tests/browser.mjs. Network disabled, file URL, 1366×900 and 390×900 viewports, two packages, 20 hash checks including pending, completed, Node import, resumed and failed import preservation. Browser downloads were canonicalized and hashed by Node and compared against separate Node simulations. Injected image markup stayed literal in both title and event log. |
| LAB commands | PASS | run, inspect, verify, experiment, report, CSV, set, save and load exercised. A CLI 10 + 20 day split gave the uninterrupted 30-day Petri Dish hash. [Commands](../README.md) |
| Paired emergence | PASS | [Raw trajectories, individual seeds, parent IDs and score traces](experiment.json). No authored outcome trigger. |
| B01, B02, B04, B05, B06 | PASS | [Matrix and limitations](../docs/PERFORMANCE.md). B04 exploratory. B05 uses separate populations. |
| Original B03 | FAIL | [Century reached with 25.88% endpoint loss](initial-long.json) |
| Indexed B03 | PASS | [Century reached with 4.08% endpoint gain](long.json), one continuous run, five subwindows per horizon |
| Hosted CI | BLOCKED | Workflow defined. Remote completion was unconfirmed when this record was written. Local equivalents were executed. |
| Physical Android and Windows | NOT RUN | Deferred. No native installers. |
| Project license | BLOCKED | MIT requires owner approval. [Third-party inventory](../third_party/README.md) |

## Paired perturbation

Run `node packages/lab/cli.mjs experiment`. Seeds 42 through 61 control initial wake offsets. Each pair starts with the same day-7 snapshot hash and then receives the same setter command with either yield 2 or 0. There are 29 autonomous agents and one inactive player. Simulate through day 90. The audit checks stock, meals, chats and aggregate coins on every sampled day. A purchase spends food and coins at start, so reservations are included. The initial accounting test omitted five pending orders at day 30. The corrected invariant is initial stock plus production less completed and pending purchases. Two early test assertions also compared raw JSON key order. They now compare detached structures.

| Metric | Unchanged production, mean [min, max] | Production stopped, mean [min, max] |
| --- | --- | --- |
| Meals | 1081.15 [1077, 1083] | 88 [88, 88] |
| Rest | 232.50 [232, 233] | 963 [963, 963] |
| Waiting | 49.05 [48, 51] | 615.70 [614, 617] |
| Social interactions | 642.60 [640, 645] | 622.80 [618, 629] |
| Harvest actions | 725 [725, 725] | 638 [638, 638] |
| Final stock | 395.25 [395, 397] | 0 [0, 0] |
| Final mean NPC hunger | 2.91 [2.69, 3.41] | 12 [12, 12] |

Seed 42, baseline tick 180. Completion 901 for unit:16 credits wages, adds two food and fires metabolism, raising hunger from 3 to 4. Decision 1021 links to 901. Market travel now qualifies and scores 39 against 27 for the square. In the stopped-production run at tick 258 the same agent finishes a conversation in event 1306. Metabolism raises hunger to 12 and fatigue lowers energy from 2 to 1. Decision 1337 links to 1306, rejects the market for lack of food and the farm for insufficient energy, and chooses home at 14 over waiting at −100. These are two observed event chains at different times. The broader comparison comes from the paired runs.

The shortage increased rest and waiting through independent conditions, stock and utility scoring. Social activity declined only modestly. Several counts have zero across-seed variance. Randomness currently affects starting offsets only. The baseline accumulates surplus food and the intervention saturates hunger. Neither scenario establishes a balanced economy or human realism.

## Remaining checks

Repeat the matched windows on a quieter machine and profile RSS separately from the GC heap. Physical device and additional browser tests remain open. Test larger untrusted packages in an isolated worker before widening import limits. Restore validates structural consistency but cannot establish a save's provenance. Review the license before any release. See [the engine contract](../docs/ENGINE.md) for error semantics and limitations.
