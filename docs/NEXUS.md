# NEXUS 1 · ANIMA author contract

Use Node 24 and the repository root. The [v2 guide](AUTHORING_V2.md) defines kinds, components, numeric expressions, stock, timers, relations and transactions. Reuse that grammar. Select schema 3 for this contract. Read the [package](../schemas/package-v3.json), [module](../schemas/module-v3.json), [answer](../schemas/answers-v3.json) and [save](../schemas/save-v3.json) schemas alongside LAB validation. JSON Schema documents structure. The compiler checks references, bounds, program size and dependencies. Run a scenario to check live preconditions and resource competition.

## Author a module

Start from [base.json](../games/anima/base.json) for a complete template. Its port namespace owns a utility kind port.member with the integer slot skill, a named guide, a guild, two backgrounds and one generated batch. Use an empty output directory.

```sh
lab() { node packages/lab/cli.mjs "$@"; }
out=$(mktemp -d)
lab module "$out/addon.json"
lab compose games/anima/base.json games/anima/modules/magic.json games/anima/modules/social.json --save "$out/game.json"
lab validate "$out/game.json"
lab capabilities "$out/game.json"
lab form "$out/game.json"
echo '{"name":"雾灯","background":"port.resident","values":{"port.skill":3,"magic.mp":5,"magic.school":"雾","magic.vow":"归航"}}' > "$out/answers.json"
lab create "$out/game.json" --answers "$out/answers.json" --save "$out/start.json"
lab preview "$out/game.json" --limit 10 --load "$out/start.json"
lab controllers "$out/game.json" --load "$out/start.json"
lab interactions "$out/game.json" --actor 9 --load "$out/start.json"
lab run "$out/game.json" --load "$out/start.json" --intent 9=magic.glow --days 1 --save "$out/day.json"
lab inspect "$out/game.json" --actor 9 --load "$out/day.json"
lab explain "$out/game.json" --rule social.ask
```

Each module declares id, exact version, api 1, capabilities and a positive budget. Require external namespaces with needs, including the owner of a target kind, grant, projected action field or world slot. A producer can extend a dependent kind by granting its own action to the kind defined by a prerequisite. The prerequisite stays unchanged. Traverse sorted namespaces, dependencies first, preserving table order. Sum all contributed rows and world keys against each budget and the active profile. The v2 compiled catalog also has to fit its byte, node and table limits.

|Capability|Tables and meaning|
|---|---|
|definitions|places, kinds, components, items, relations|
|state|world, with globally unique integer slots|
|attributes|attributes, one qualified ID per field|
|population|profiles, people, generators, batches|
|actions|actions, grants pairing kind with action|
|interactions|interactions automatically grant to actor|
|events|events including subscriptions and delayed transaction requests|

The host composes local JSON. Modules cannot load files, callbacks, dynamic code, network adapters or host handles through this grammar. An extension runs only at validation, construction, evaluation of a bound rule or scheduled dispatch. An unused definition can cost load time, catalog memory and snapshot space. No module polling loop. Capabilities specify allowed declarations. They provide no isolation between cooperating writers. World slots and live event owner fields can be shared. For events with dynamic owners, field existence and bounds are checked when evaluated. Avoid loading packages from parties you do not trust into a resource-sensitive host. Large synchronous parsing and costly bounded operations remain possible. TypeScript provides no process isolation.

## Characters and forms

A field declares id, kind, label, type and default. Optional description and visible affect inspection. Use int with min/max, boolean, enum with ordered options, text with length bounds up to 128 UTF-16 units, ref to a named person, or tags with up to 12 distinct identifiers. At most 32 definitions per kind. Give int, boolean or enum a unique slot to expose its integer, 0/1 or zero-based option index to the existing 24-slot rule engine. Slot writes check the declared range on every instruction, including intermediate writes. All other properties are cold identity data. References resolve via inspect(id).identity.references and return null after removal. Visibility is presentation metadata, never a secret.

Use one kind, its disjoint components, at most one reusable profile and a person. No profile inheritance. A person has id, name, optional bio and profile. Both kits may carry kind, place, values keyed by qualified attribute, stock, equip, links, allow, autonomy and after. Stock and values override by key, links concatenate, other supplied values replace the earlier layer. Duplicate links fail. Equipment needs a held unique item and a declared slot. allow restricts bound actions, autonomy toggles utility on nonpassive kinds. Initial non-roster counts and runtime spawn use kind defaults. Named biographies stay off the scheduler.

Generators select weighted [value,weight] pairs from names and optionally profiles, places and per-field pools. Ranges draw inclusive integers. Keep range and pool keys disjoint. A shared profile correlates affiliation, items, tags and location. A place draw overrides it. Batches specify id, preset and count. Generator 1 starts per ordinal from the seed folded with each UTF-16 unit of namespace.batch#ordinal via unsigned imul(state XOR unit,16777619). Advance with the existing uint32 LCG for sorted ranges, sorted pools, then name, optional place and optional profile. Scale by 2^32 and floor. Finite precision gives slight weight quantization. Missing pools consume no draw. Each require list is conjunctive, using field, op (eq, ne, ge or le) and literal value. Ordered tests need integers. Reject unsatisfied draws after tries (1–16). A structural failure such as graph capacity rejects the entire scenario.

Root entry with mode create supplies creator.kind and name, optional backgrounds, budget, require and after. Attributes marked create appear in resolved order. showIf refers to an earlier creation field. An absent prerequisite hides dependants. Unknown or hidden user input fails. Visible answers or field defaults override the selected profile. Each cost charges (value − min) × cost. A background can set non-input properties, placement, equipment and starting links. The first listed background is the default. Make defaults valid for the bundled player. Headless Foundation.open(raw,seed,undefined,trace,undefined,answers) also accepts explicit valid inputs. Opening constructs a fresh world. The caller adopts the result on success. In-session creation is deferred.

## World and entry

1. Validate the module graph, root require equalities on initial world fields and resource caps. Prepare identities and map forward references.
2. Allocate kind initial counts, named people in module/table order, batches in order, then the created participant. Resolve named IDs via world.resolve("port.guide"), generated IDs via port.roster#1 and the created participant via $entry. Names can repeat.
3. Apply kits, create links once both endpoints exist, enqueue after at tick one with owner, then timers. Optional warmup up to 10,000 ticks runs normal dispatch with the default job budget before control attaches. The entry entity exists during warm-up. A missing designated participant aborts adoption.
4. Assign control. Use {"mode":"fixed","initial":["port.guide"]}, {"mode":"observer"}, {"mode":"possess","eligible":["port.member"]} or {"mode":"party","eligible":["port.member"],"limit":2,"initial":["port.guide"]}. Only possess and party accept assign([1,3]) or LAB controllers GAME --party 1,3 --save FILE. Clear with [] or --party none. Eligibility is by kind. Control cancels a wake, retains active work and restores a released idle utility actor with a wake one tick later. Every intent still checks the same rules. Busy actors cannot start another action. withdraw(id) cancels uncommitted controlled work. Losing the final participant assigns a live named successor if configured. Otherwise onLoss defaults to observe or can be end, ending control while simulation remains inspectable.

## Interaction, event and replay contract

See [social](../games/anima/modules/social.json) and [conflict](../games/anima/modules/conflict.json). An interaction is a targeted action with actor kind, target kind, optional visible gate combined with when, response expression, optional costs and decline, and success effects. Response is evaluated once at completion before costs into reserved local.response. Both outcomes pay costs. The response branch runs in the same journal. Any failure reverses all writes. Nested branches cannot declare locals. A valid decline counts as a completed action. finish fires on either committed outcome. Use emit within a branch for outcome-specific work. The pending job is the session, one per actor, with no dialogue transcript or additional rounds. Options list bounded currently eligible offers. A specific manual target can be addressed directly.

For autonomous decisions in a bucket of n > K IDs, let B = ceil(n/K). Start at ((turn mod B) × K + floor(turn/B) + actorID − 1) mod n. Visit K contiguous IDs with wraparound. Persist one turn counter per deciding actor and increment once per decision. The first B consecutive decisions starting at a block boundary cover a stable bucket if the binding is queried every time. Cooldowns, changing membership and higher utility alternatives can still prevent selection. Small buckets preserve original order. Reads never advance counters.

Use compile(raw) from packages/core/nexus.ts for spec, usage and catalog inspection. This is a detached compiler result. Hosts interact through Foundation.open, resolve, inspect, controllers, assign, options, intent, withdraw, advance and save. Ordinary save and replay use the [migration contract](MIGRATION.md). Callers record ordered external commands at absolute ticks, including control changes and cancellations. There is no executable plugin, arbitrary query language, content migration callback or private module heap. Use existing integer world slots, entities, items, edges and jobs for persistent state.
