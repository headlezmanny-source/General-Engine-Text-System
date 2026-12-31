# GETS Presentation Backlog

Status: DEFERRED. Core extensibility takes priority. This is a requirements record, not implementation approval.

## Future presentation capabilities
- Modern responsive web player and optional retro terminal renderer.
- Native CMD/PowerShell/TTY adapter as a separate optional target; evaluate xterm.js for embedded terminal rendering before choosing a dependency.
- ASCII, Unicode and ANSI art, authored character assets, generated character maps, configurable glyphs and colors.
- Resizable windows, adjustable font size, wrapping/reflow, CJK width and IME support, keyboard and touch input.
- Optional green/amber/monochrome CRT styling; no mandatory effects.
- Shared semantic presentation API; rendering must not mutate simulation state or change deterministic outcomes. All modes use the same game content and portable saves.
- Offline operation, accessibility, safe handling of terminal control sequences, bounded output history, license and bundle-size review.

## Core-first gate
Before presentation expansion, review GENESIS and validate generic target selection, entity lifecycle, scoped rules, independent events, sparse relations, inventory/ownership primitives, content composition, save migration, authoring diagnostics and long-term performance. These are proposed Phase 002 priorities, not claims of implemented functionality. Preserve deterministic replay and bounded resource consumption. Investigate reported RSS growth and verify real-device behavior. Do not implement Studio, visual polish or terminal dependencies under this backlog item.

Acceptance of presentation work requires a separate scope decision. No merge or release is authorized by this document.
