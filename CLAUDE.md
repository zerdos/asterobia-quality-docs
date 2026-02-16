# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Asterobia is a spherical-planet RTS/strategy game built with Three.js (vanilla JS, no bundler). Currently in **Phase 0 "Netcode Readiness"** — refactoring toward a host-authoritative, deterministic, backend-ready architecture. Releases 001–012 are complete; Release 013 (Multiplayer Handshake & Host Authority) is next.

Live at: [play.asterobia.com](https://play.asterobia.com)

## Development

```bash
npm start              # Serves on http://localhost:8081 (http-server, no build step)
```

No bundler, no transpilation. The game loads via ES modules from `src/Main.js` → `src/Core/Game.js`. Supabase is the only npm dependency (for multiplayer/persistence).

### Environment

Copy `.env.example` to `.env` and fill in Supabase credentials (URL + anon key).

## Architecture

### Dual-Loop Runtime
- **SimLoop** (`src/SimCore/runtime/SimLoop.js`): Fixed 50ms (20Hz) authoritative tick. All game logic runs here.
- **RenderLoop**: `requestAnimationFrame` for interpolated visuals. Render never mutates sim state.

### Command Pipeline (Strict)
```
UI/Input → InputFactory → CommandQueue → SimCore
```
Direct state mutation from input is **abolished**. All input goes through `src/SimCore/runtime/InputFactory.js` → `src/SimCore/runtime/CommandQueue.js`.

### Key Directories
- `src/SimCore/` — Authoritative game logic kernel (deterministic, renderer-agnostic)
  - `runtime/` — SimLoop, Store, CommandQueue, InputFactory, SeededRNG, IdGenerator, StateSurface, VisionSystem
  - `transport/` — ITransport interface, LocalTransport, SupabaseTransport
  - `persistence/` — SaveManager, SaveSchema, StorageAdapter
  - `domain/` — UnitModel, TypeBlueprint, FeatureRegistry
  - `rules/` — StatsEngine, BlueprintValidator
- `src/Core/` — Game orchestrator (Game.js ~2000 lines), Input, InteractionManager
- `src/Entities/` — Unit.js (~1500 lines, monolith — high risk, see below)
- `src/World/` — FogOfWar (GPU-based), Planet, Terrain, RockSystem
- `src/Camera/` — SphericalCameraController4 (v4, well-refined)
- `src/Navigation/` — PathPlanner, SphericalNavMesh
- `src/Math/` — SphericalMath (reliable utility library)
- `src/UI/` — Debug overlays and panels (modular, independent)

### Determinism Invariants (Binding)
- **No `Math.random()` in logic** — use `SimCore.rng` (Mulberry32 seeded PRNG)
- **No `Date.now()` for IDs** — use `IdGenerator` (sequential deterministic)
- **Fixed timestep only** — no `dt` variance in simulation logic
- **Deterministic sort** — always use unit ID as tie-breaker when distances are equal

### State Separation
- **Authoritative state**: serializable via `StateSurface.serializeState()` (positions, HP, queues — no meshes/materials)
- **Render state**: Three.js objects that mirror sim state, never authoritative

## High-Risk Code Areas

1. **`src/Entities/Unit.js`** — Monolith handling movement, path following, animation, effects, interaction. Path following is the most fragile system. Any change can ripple.
2. **`src/Core/Game.js`** — God object orchestrating everything. Update order matters: Camera → Units → FOW → Rendering.
3. **FogOfWar vs VisionSystem overlap** — Two competing visibility systems; ownership needs clarification.

## Multi-Agent Workflow

This repo is operated by multiple AI agents coordinated through a human owner (Ádám):
- **Claude Code**: Primary coder. Implements features per canonical specs.
- **Antigravity (Gemini)**: Repo operator, quality gatekeeper, doc maintainer.
- **ChatGPT**: Spec guardian, prompt writer. Read-only on GitHub.

### Key Protocols
- **Fresh session**: Read `docs/STATUS_WALKTHROUGH.md` → execute the `## NOW` section. Don't ask questions first.
- **Required reading**: `docs/STATUS_WALKTHROUGH.md`, `docs/IMPLEMENTATION_GATES.md`, `docs/CANONICAL_SOURCES_INDEX.md`, `docs/RELEASE_PLAN.md`
- **After every implementation**: Output a Hungarian test checklist (Teszt célja, Lépések, Elvárt eredmény, PASS/FAIL kritérium).
- **After every commit/push**: Provide commit SHA + raw links for changed files.
- **Force push to main is forbidden.** Direct pushes to main are allowed only for doc updates.
- **Canonical specs win** over audit notes, which win over chat.
- **Bugbook rule**: If a bug recurs twice, add it to `docs/BUGBOOK.md`.

## Testing

Manual smoke testing is the primary verification method (no automated test runner configured for the browser game). See `SMOKE_CHECKLIST.md` for the full checklist.

Unit tests exist under `src/SimCore/__tests__/` for determinism verification, transport, and state surface — these are standalone JS test files.

### Smoke Test (Quick, 2 min)
1. `npm start` → open `http://localhost:8081`
2. Click "INITIALIZE LINK" → loader → planet visible
3. Camera: LMB drag pans, RMB drag orbits, scroll zooms
4. Click unit → green glow; click terrain → deselect

## Implementation Gates

PRs touching movement, vision/FOW, command queue, or state serialization must satisfy the quality gates in `docs/IMPLEMENTATION_GATES.md`. Key rules:
- Lane scheduling: LOCOMOTION, TOOL, WEAPON, PERCEPTION lanes are mutually exclusive within-lane
- Slope bands: 0–10° full speed, 10–40° penalty, 40–60° critical, >60° blocked
- Perception: only local player units reveal FOW; enemies never reveal
- maxSources soft cap 64, hard ceiling 256 (GPU buffer)

## Release Process

Releases follow `docs/RELEASE_PLAN.md` (R001–R013+). Each release:
1. Branch: `work/rXXX-<name>`
2. PR with verification evidence (logs, screenshots)
3. Ádám approval (PASS/FAIL) required before merge
4. Post-merge: update `docs/CURRENT_SYSTEM_SPEC.md` and `public/versions.json`

## Claude Code Skills

Local skills in `.claude/skills/` enforce project-specific rules:
- `asterobia-determinism-gate` — pre-merge determinism verification
- `asterobia-input-closure` — InputFactory/Transport closure enforcement
- `asterobia-multiplayer-preflight` — multiplayer readiness checklist
- `asterobia-backend-persistence` — save/load and schema versioning
- `asterobia-bug-discipline` — bug logging protocol
- `asterobia-ui-webcomponents` — glassmorphic UI component patterns
- `asterobia-web-smoke-tests` — Playwright browser testing patterns
- `asterobia-bazdmeg` — BAZDMEG workflow and quality gates

## Slash Commands

- `/determinism-scan` — Run determinism blocker audit (Gate 01 patterns)
- `/small-commit` — Stage specific files, commit with co-author, push
- `/work-discipline` — Work discipline enforcement
