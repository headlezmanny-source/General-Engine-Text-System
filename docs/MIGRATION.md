# Portable save policy

The typed v2 profile uses a sorted exact snapshot with engine 0.2.0-rc.1, a content digest and the resolved module versions. The [save schema](../schemas/save-v2.json) describes the wire form. Restore builds a new world, validates references and uniqueness, checks capacity and endpoint constraints, and reconstructs indexes. Adopt the new instance only when the promise resolves. Pending work can legitimately have stale requirements. Its effects are revalidated at completion. A content hash identifies a compatible world and provides no authentication of the state.

Old packages remain executable on their original v1 rules. To wrap a GENESIS save, supply the original content including the original population override if one was used.

```sh
node packages/lab/cli.mjs migrate games/petri-dish.json --load tests/fixtures/genesis.save.txt --save wrapped.json
node packages/lab/cli.mjs run petri-dish --load wrapped.json --days 20
```

This yields the original day-30 fingerprint 08e25af69b8d39687bc58240467165524beaed16b0bc69c1a871187eb13364c9. The fixture was captured from unmodified GENESIS on day 10. The [compatibility envelope](../schemas/compatibility-v2.json) carries the complete validated v1 payload, including pending reservations. Exporting after loading it produces native v1 again so existing readers can still use it. Direct v1 imports and synthetic v0 normalization are retained. For nondefault counts supply the actual resized JSON to migrate. CLI --population is applied to run and inspect only.

There is no automatic reinterpretation of v1 as live v2 entities. V1 IDs combine a template and ordinal, costs have already been debited and wildcard completion rules run synchronously. V2 uses monotonic numeric identities, completion-time transactions and delayed subscriptions. The missing mapping of paid costs, entity identity and trigger timing requires a game-specific conversion. A mismatched mode, version, package or module fingerprint returns VERSION or SCHEMA. No fallback drops unsupported rows. The lab and browser refuse a mismatched save before replacing the current state.

## ANIMA 0.3.0-rc.1

openWorld routes schema 3 to the same FOUNDATION authority under an explicit new fingerprint and session. Original v1, wrapped v1 and v2 remain on their previous contracts. A v3 save includes generator version 1, creation answers, party, ended and decision cursors. Rebuild the cold roster deterministically from the original package, answers and seed. Restore live attributes, graph, item serials, event sequence, active interactions, controllers and simulation RNG from validated rows. Validate kind consistency, membership, bounds and references before publishing. A host may supply a trusted yield function as argument five. JSON decoding, roster preparation and some indexing still run synchronously. No partial adoption on rejection.

Do not edit version numbers to convert data. Changing a module or its presence requires the original package for that save. Mismatched content, generator, schema or references reject the import. No generic conversion of arbitrary changed state is supported. A save is a portable checkpoint, with no proof of provenance, immutable history or tamper resistance.
