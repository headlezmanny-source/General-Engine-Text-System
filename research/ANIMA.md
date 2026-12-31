# ANIMA source review

Inspected shallow Git checkouts directly. No imported code or additional packages.

- [rot.js RNG](https://github.com/ondras/rot.js/blob/46782e248c2db9d379a5e4f13bb8323f18dff04b/src/rng.ts), BSD-3-Clause, license.txt. getWeightedValue accumulates weights and compares a uniform draw, clone copies getState into setState. Use an explicit list and bounded integer weights with the existing uint32 stream. Avoid shared mutable draws between population batches and simulation.
- [Neighborly](https://github.com/ShiJbey/neighborly/blob/1303cee0b8c404b1e3cf439e5c1a4b74d5e4ffe3/src/neighborly/defs/defaults.py), MIT, LICENSE. DefaultCharacterDef.instantiate splits initialize_name and initialize_traits from construction. Name overrides precede factory fallback and trait tags support weighted choice. Use shared profiles and explicit overrides, keep name generation independent of runtime ID, omit executable factories and any fixed life stages.
