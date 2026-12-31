# GETS · General Engine Text System

GENESIS is an offline text-world simulation candidate. The same kernel drives a browser player and a command-line laboratory. Try a coastal settlement in **潮汐镇** or manage observation and maintenance in **极夜观测站**. Both are JSON packages. No account, GPU, model, service or runtime network access is needed.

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

## LAB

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

## Review

- [Project state](PROJECT_STATE.md) and [acceptance evidence](reports/ACCEPTANCE.md)
- [Architecture and API](docs/ARCHITECTURE.md) and [content contract](docs/ENGINE.md)
- [Package](schemas/package-v1.json) and [save](schemas/save-v1.json) structural schemas
- [Upstream audit](research/README.md), [dependency inventory](third_party/README.md) and [decisions](decisions)
- [Roadmap](ROADMAP.md) and [changes](CHANGELOG.md)

No project license has been approved. MIT is a proposal. This branch is a review candidate.
