# Tasks: engine-core

`[x]` means shipped in v0.1.0 (the commit is named). `[ ]` means open. The shipped tasks were implemented outside Kiro, before this spec was reconciled. Requirement numbers point to `requirements.md`. Property ids (P1..P8) point to `design.md` section 8.

Shipped commits:

- `319403a` Add game schema validator, bundle build, release workflow and hello example
- `dd228bf` Add canvas renderer, input, asset loader and DOM widgets
- `7b79d56` Add simulation, rules engine, behaviors registry and createGame; release 0.1.0 contract notes
- `f7a13c4` Add handoff notes and a runnable CyberOps rule set

## Shipped

- [x] **T1 Workspace, lint, CI.** `fa35b2c`. R12, R14. Files: `package.json`, `eslint.config.js`, `.github/workflows/ci.yml`.
- [x] **T2 Schema types, validator, JSON Schema.** `319403a`. R10. Files: `engine/src/schema/*`. Tests: `validate.test.ts`, `validate.prop.test.ts` (P8).
- [x] **T3 Seeded RNG.** `7b79d56`. R3. File: `core/rng.ts`.
- [x] **T4 World and geometry.** `7b79d56`. R4, R9. Files: `core/world.ts`, `core/geometry.ts`.
- [x] **T5 Simulation: scenes, spawn, tick order, timers, movers, AI, collisions, health.** `7b79d56`. R2, R5, R9, R17. File: `core/sim.ts`. Tests: `sim.test.ts`.
- [x] **T6 Rules engine and `$` references.** `7b79d56`. R15. Files: `rules/expr.ts`, `rules/types.ts`, `sim.dispatch`.
- [x] **T7 Registry and the full behavior catalog.** `7b79d56`. R11, R16. Files: `core/registry.ts`, `behaviors/*`.
- [x] **T8 Asset loader, input, renderer.** `dd228bf`. R6, R7, R8. Files: `io/*`. Tests: `assets.test.ts`, `input.test.ts`, `renderer.test.ts`.
- [x] **T9 DOM widgets and UI host.** `dd228bf`. R18. Files: `ui/*`. Tests: `ui.test.ts`, `safety.test.ts`.
- [x] **T10 Tables and `spawnFromTable`.** `7b79d56`. R19. File: `behaviors/actions.ts`. Test: `sim.test.ts` "never puts two rows on one host".
- [x] **T11 `createGame` and `createSimulation`, game events.** `7b79d56`. R1, R20. Files: `core/game.ts`, `index.ts`.
- [x] **T12 Build, manifest, schema and docs generation, size gate.** `319403a`. R12, R16. Files: `vite.config.ts`, `scripts/gen.ts`, `scripts/check-size.mjs`.
- [x] **T13 Release workflow.** `319403a`. R12.4, R12.5. File: `.github/workflows/release.yml`.
- [x] **T14 Example `hello`.** `319403a`. R13. Dir: `examples/hello/`.
- [x] **T15 Handoff notes and runnable CyberOps rule set.** `f7a13c4`. Dir: `docs/handoff/`.

## Open

### Decisions that need an answer

- [x] **T16 Draw order.** R8.2, R6.10. Decision (owner): layer, then array order; `scene.sortBy: "y"` opts in to y-sorting inside a layer. `src/order.ts` is used by the renderer and by click hit-testing. Property P9 in `order.prop.test.ts`. Naming `sortBy` in CONTRACT and the schema is in the schema/contract PR (T17).

- [ ] **T17 Percent positions.** CyberOps authored 18 to 84 in a 960 by 540 scene. Smallest additive design:
  - **Proposal A (recommended):** optional `scene.units: "px" | "percent"`, default `"px"`. With `"percent"`, an instance's `x` and `y` are percentages of the scene size (0 to 100) and are converted once in `spawnInstance` (`x * size[0] / 100`). Component sizes stay in pixels. The `spawn` action is unchanged (pixels). Cost: about 6 lines in `sim.ts`, one key in the validator and schema, one line in CONTRACT Â§8, one `select` in the editor's scene form.
  - Proposal B: per-instance `xPct` and `yPct` keys. Mixed units per entity, more keys, more places to look.
  - Proposal C: a `$scale` reference or helper. Needs code in the game repo or a new reference type, and fits poorly with static JSON.
  - Needs an answer before any code. CONTRACT Â§8 is shared, so the owner posts it for Andrew and Rakhmonjon.

- [x] **T18 `kind` on instances.** R8.9. Decision: metadata only. It is stored in `props.kind`, readable as `$self.kind`, and never drawn. A visible label is already available through the `label` component. Reason: drawing it would add a game-specific styling rule to the renderer. Still open: one sentence in CONTRACT Â§8 ("`kind` is not drawn"). Needs the owner's approval because CONTRACT is shared.

### Property tests (Kiro session, step 4)

- [x] **T19 P1 determinism.** R2.7. `core/sim.prop.test.ts`.
- [x] **T20 P2, P3 world ids and pending removal.** R4. `core/world.prop.test.ts`. Found a real bug (generated id repeated a removed id); fixed in the commit that adds this test.
- [x] **T21 P4, P5 collision.** R9. `core/geometry.prop.test.ts`.
- [x] **T22 P6 validator mutations.** R10. `schema/mutation.prop.test.ts`.
- [x] **T23 P7 manifest and docs freshness.** R16. `behaviors/manifest.prop.test.ts`, `scripts/docs.ts`.

### Remaining engine work

- [x] **T24 Coverage tests.** Requirements that had no test before this task, and the commit that added one:
  - `4470746`: R3 (RNG properties), R15.5 to R15.8 and R17.7 (reference, interpolation and target properties).
  - `5f7c222`: R5.1 to R5.4, R5.6 to R5.8, R5.10 (scenes), R6.2 (key names), R7.5, R7.6 (camera property), R9.5 (re-touch collide), R9.11 (AI), R9.12 (health), R9.13 (inventory), R18.11 (log cap), R1.8 (snapshot isolation).
  - `9f63898`: R2.10 (ended state), R2.11 (event cap), R15.2, R15.9 to R15.11, R17.1, R17.2, R17.4 to R17.9, R19.3, R19.5, R19.7, R20.2 to R20.7.
  - `e883076`: R1.11. The test found a bug in `createGame`, fixed in the same commit.
  - `bd2cce6`: R1.4, R1.6, R1.7, R1.12, R1.13 (createGame), R2.2, R2.4, R2.5 (frame loop), R20 through `game.on`.
  - `861fe5b`: R16.1 to R16.5 (exact catalog).
  - Still without an automated test: R1.3 (preload before the loop is only implied), R1.5 (`stop`), R1.9 for `sound` and `text` through `game.on`, R2.3 (one render per frame), R7.3, R7.4, R7.8 (devicePixelRatio, `imageSmoothingEnabled`, bar fill), R8.6 (the `missing-asset` event from `createGame`; the placeholder drawing is tested), R12 (build and release; checked by `check-size.mjs` and CI, not by tests), R13.3, R13.4 and R14.5 (manual browser checks), R14.2 (currently violated, see design.md deviation 15), R14.4 (T25), R19.2 (weighted random distribution).
- [ ] **T25 Performance benchmark.** R14.4. `engine/scripts/bench.ts`, run with `pnpm -F engine bench`, no new runtime dependency. 500 entities (movers, colliders, a rule on `tick`), 60 ticks, report the worst and mean ms per tick. Target: under 16 ms per tick on a laptop.
- [x] **T26 One lint command.** R12.4. `pnpm lint` in the root `package.json` is the only definition. CI, the release workflow, the `ts-typecheck-lint` save hook and the pre-commit check all call it. No per-package lint script, so there is no second definition.

### Kiro tooling (this session)

- [x] **T27 Hooks.** `.kiro/hooks/`: generated-docs check on behavior saves, typecheck and lint on `.ts` saves, validate `game.json` on save.
- [x] **T28 Steering update.** `structure.md`, `tech.md`, `behavior-authoring.md`.
- [x] **T29 `KIRO_LOG.md` entry.**
