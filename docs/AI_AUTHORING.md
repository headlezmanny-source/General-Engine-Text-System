# Creating GETS content with GPT, Claude or another agent

Give the agent this file, [the authoring contract](AUTHORING_V2.md), [the input schema](../schemas/package-v2.json) and one nearby game example. No source-code access is necessary.

1. State the user-visible goal, independent constraints and at least one outcome that is allowed to vary. Model resources as explicit inventories, shared counters as world fields and interactions as co-located targets. Avoid a rule that simply sets the desired outcome.
2. Start from `node packages/lab/cli.mjs scaffold draft.json`. Use a fresh output filename. Define one module, its exact version, a place and two kinds before expanding. Make one manual or utility actor. Start with nonzero initial counts. Give containers enough capacity. Reuse components without overriding fields.
3. Write timing and failure cases in words. Make each when valid at both start and completion. Avoid zero delays. Use explicit give and take for changes to the total supply. Check quantity before transfer. Empty a bag before removal. Use only the documented prefix arrays.
4. Qualify references as namespace.id. Declare direct needs for each external table. Check global world field collisions and keep the target bucket within the scan limit. Use a separate module file to test composition.
5. Run validate, then explain with --rule, then inspect with --actor, then run for 1, 30 and 365 days with a fixed --seed. Save a checkpoint mid-action. Compare a split run against continuous execution. Look at failures, idle loops, queue growth, unreachable goals and exhausted stocks.
6. Test two production or arrival rates with --set. Record outcomes and at least one parent-linked action from the trace. Report missing primitives separately. Do not change the kernel to hide a scenario gap.

Deliver JSON and the exact commands used. Without execution access, mark the example unverified. Do not add executable code, web requests, filesystem references, comments, Markdown fences or secrets inside the JSON.
