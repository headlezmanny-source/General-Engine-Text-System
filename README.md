# GETS · General Engine Text System

ANIMA 0.3.0-rc.1 is an offline, deterministic text-world engine for the browser and Node.js. Define actions, target selection, transfers, relationships and independent events in JSON. No account, GPU, model, service or runtime network access is needed.

[ANIMA handover](reports/anima/ACCEPTANCE.md) · [NEXUS 1 authoring](docs/NEXUS.md) · [Performance](reports/anima/PERFORMANCE.md) · [Draft PR #3](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/3)

Open dist/index.html, choose 北港 · 奇幻, expand 创建角色 and change the school to 雾. Try the equivalent modern and horror forms. All three use the same compiler. Run node packages/lab/cli.mjs form games/anima/fantasy.json to inspect the author contract.

[FOUNDATION handover](reports/foundation/ACCEPTANCE.md) · [Authoring](docs/AUTHORING_V2.md) · [AI guide](docs/AI_AUTHORING.md) · [Migration](docs/MIGRATION.md) · [Performance](reports/foundation/PERFORMANCE.md) · [Draft PR #2](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/2)

## Start here

Use Node.js 24 and npm. The initial install needs registry access or a populated cache.

```sh
npm ci --ignore-scripts --no-audit
npm run build
npm test
npm run typecheck
npm run lint
npm run lab -- verify
```

Open **dist/index.html** locally. The file is self-contained. Choose a world, select an action and press **推进至完成**. The clock only advances when instructed. Try **前往农场** and then **收割领薪**. Expand the requirements to see why other actions are unavailable. Use **存档** and **读档** to exchange JSON with LAB. Load the matching package first. Changing worlds or restarting discards unsaved progress. The inspector lists up to 200 other entities. The UI controls the first manual entity.

## FOUNDATION LAB

Choose **远征** to equip a meter and direct one member of an autonomous team. **定居点** and **医院** are observation worlds. The first two menu options run GENESIS content with its original timing and save contract. Use the same package when restoring a save. The fourth FOUNDATION experiment combines a standalone timer world with an independently authored receiver. Load the resulting sky.json using 载入游戏包.

```sh
node packages/lab/cli.mjs scaffold starter.json
node packages/lab/cli.mjs validate starter.json
node packages/lab/cli.mjs explain games/foundation/hospital.json --rule ward.finish
node packages/lab/cli.mjs run games/foundation/expedition.json --intent 1=trek.fit --days 1
node packages/lab/cli.mjs compose games/foundation/signal.json games/foundation/array.json --save sky.json
node packages/lab/cli.mjs run sky.json --days 10 --seed 42
node packages/lab/cli.mjs pairs > pairs.json
npm run bench:foundation -- quick
npm run evidence
```

## GENESIS LAB

From the repository root, use these commands. Writes use exclusive creation, so pick a fresh save filename on each run. Direct Node invocation keeps JSON free of npm banners.

```sh
node packages/lab/cli.mjs run petri-dish --seed 42 --days 365 --population 1000 --trace 0
node packages/lab/cli.mjs run relay --days 7 --intent you:1=deploy
node packages/lab/cli.mjs run petri-dish --days 10 --save first.save.json
node packages/lab/cli.mjs inspect petri-dish --load first.save.json --actor unit:1
node packages/lab/cli.mjs run petri-dish --load first.save.json --days 20
node packages/lab/cli.mjs run petri-dish --days 90 --set 7:yield:0 --format csv
node packages/lab/cli.mjs experiment > sweep.json
node packages/lab/cli.mjs report sweep.json
node packages/lab/cli.mjs verify
npm run bench -- fast
```

A package argument may also be a local JSON file. Paths are supplied by the operator. No paths are read from content. Days and intervention day are relative to the loaded clock. An intent is submitted before stepping. Set applies after the indicated number of days, including zero. Record external commands separately to replay them. Population override resizes group two in the two-group layout and changes the content hash. Repeat that override on load. The browser samples use default counts. CSV gives sampled trajectories and JSON includes aggregate counters and a bounded trace sample.

For Chromium testing use an installed Chrome with `CHROME=/absolute/path/to/chrome npm run browser` or install the matching Playwright browser with `node node_modules/playwright-core/cli.js install chromium` then run `npm run browser`. See [performance](docs/PERFORMANCE.md) for expensive opt-in suites.

## GENESIS reference

- [Project state](PROJECT_STATE.md) and [acceptance evidence](reports/ACCEPTANCE.md)
- [Architecture and API](docs/ARCHITECTURE.md) and [content contract](docs/ENGINE.md)
- [Package](schemas/package-v1.json) and [save](schemas/save-v1.json) structural schemas
- [Upstream audit](research/README.md), [dependency inventory](third_party/README.md) and [decisions](decisions)
- [Roadmap](ROADMAP.md) and [changes](CHANGELOG.md)

No project license has been approved. MIT is a proposal. This branch is a review candidate.
