# Dependency inventory

GETS has no license grant yet. MIT is proposed for owner review. The lockfile pins package URLs and integrity metadata. No external fonts, artwork or services are required. The inline scene is original vector markup.

| Package | Version | License per package | Role |
| --- | --- | --- | --- |
| zod | 4.1.12 | MIT | Runtime validation, JSON Schema export. The build embeds [the notice](ZOD.txt) in the HTML. |
| typescript | 5.9.3 | Apache-2.0 | Strict core type checking |
| esbuild and matching platform binary | 0.25.12 | MIT | Browser bundling |
| prettier | 3.6.2 | MIT | Formatting gate |
| fast-check | 4.3.0 | MIT | Property tests |
| pure-rand | 7.0.1 | MIT | Transitive test dependency |
| playwright-core | 1.56.1 | Apache-2.0 | Browser automation |

The executable used for local browser tests was Chromium 141.0.7390.0 from @sparticuz/chromium 141.0.0 installed outside the project. No browser binary, npm packages or benchmark-only ECS libraries are redistributed in this repository. See [research](../research/README.md) for separately inspected and compared projects. Review applicable notices again before shipping binaries.
