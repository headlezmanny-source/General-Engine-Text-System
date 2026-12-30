# ADR 2 · Exact events and portable checkpoints

Use a binary heap of absolute integer deadlines and an explicit sequence number. Relative time shifts, frame ticks and pairwise scans would introduce avoidable work. Removal by ID is infrequent and rebuilds the heap. Serialize a sorted queue. Do not serialize derived indexes, narrative history or performance timers.

Charge start costs once. Refusing the intent changes nothing. Undo all completion writes on an out-of-bounds effect, including earlier rule writes, while retaining the spent cost and applying cooldown. Content that requires a refund must use a different reservation policy in a future schema. No mid-action preemption or recursive event emission. Explicit clamping is the only saturating operation.

No approximation or LOD. The player pauses on idle. LAB interventions are external commands at a specified boundary. Only immediate completions, idle deadlines and external intervention wakeups drive new decisions. Future changes to these semantics require a version decision and differential replay.
