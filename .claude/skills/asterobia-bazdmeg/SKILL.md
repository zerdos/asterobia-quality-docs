---
name: asterobia-bazdmeg
description: "BAZDMEG Method workflow checkpoint system for Asterobia. Enforce quality gates at three phases: pre-code, post-code, and pre-PR. Use when: (1) starting a new feature or bug fix, (2) finishing AI-generated code before review, (3) preparing a pull request, (4) running a planning interview, (5) auditing automation readiness, (6) preventing AI slop. Triggers: 'bazdmeg', 'pre-code checklist', 'post-code checklist', 'pre-PR checklist', 'planning interview', 'quality gates'."
---

# The BAZDMEG Method (Asterobia Edition)

Seven principles for AI-assisted development, integrated with Asterobia's binding protocols.

## Quick Reference

| # | Principle | One-Liner | Deep Dive |
|---|-----------|-----------|-----------|
| 1 | Requirements Are The Product | The spec (Canonical) is the truth | `spec_sources/` |
| 2 | Discipline Before Automation | Follow `PLANNING_PROTOCOL.md` | `docs/PLANNING_PROTOCOL.md` |
| 3 | Context Is Architecture | Determinism & Authority separation | `docs/CURRENT_SYSTEM_SPEC.md` |
| 4 | Test The Lies | SimCore regression & HU Smoke checks | `SMOKE_CHECKLIST.md` |
| 5 | Orchestrate, Do Not Operate | Claude codes, Antigravity audits | `docs/START_HERE.md` |
| 6 | Trust Is Earned In PRs | Verified by SHA + RAW links | `docs/IMPLEMENTATION_GATES.md` |
| 7 | Own What You Ship | Explain the "Why" in every commit | `docs/NOTES_CLAUDE.md` |

## Effort Split

| Activity | Time | Why |
|----------|------|-----|
| Planning | 30% | `PLANNING_PROTOCOL.md` steps 1-5 |
| Testing | 50% | `IMPLEMENTATION_GATES.md` & HU tests |
| Quality | 20% | Audit, Doc updates, Registry updates |
| Coding | ~0% | AI writes; Humans (Ádám) approve |

---

## Workflow: Planning Interview

Run this interview BEFORE any code is written, in alignment with `docs/PLANNING_PROTOCOL.md`.

1. **What problem are we solving?** -- State the problem in your own words.
2. **What data already exists?** -- SimCore Store? StateSurface?
3. **What is the user flow?** -- Input -> Command -> Sim -> Render.
4. **What should NOT change?** -- Determinism invariants.
5. **What happens on failure?** -- Rollback / Error handling.
6. **How will we verify it works?** -- HU Test Scenario (Mandatory).
7. **Can I explain this to a teammate?** -- Clarity check.

---

## Checkpoint 1: Pre-Code Checklist
- [ ] Read `docs/STATUS_WALKTHROUGH.md`?
- [ ] Read relevant specs in `spec_sources/`?
- [ ] Is `docs/PLANNING_PROTOCOL.md` Step 5 approved?

## Checkpoint 2: Post-Code Checklist
- [ ] Determinism Gate passed (SimCore changes)?
- [ ] Every line explained in commit/PR?
- [ ] No backdoors in `Input.js`?

## Checkpoint 3: Pre-PR Checklist
- [ ] HU Test Scenario written in Hungarian?
- [ ] Commit SHA + RAW links ready?
- [ ] `BUGLIST.md` updated?

---

## Automation-Ready Audit (Asterobia)

| Gate | Requirement | Status | Why |
|------|-------------|--------|-----|
| CI Speed | Under 10 min | PASS | Playwright/Vitest run fast locally. |
| Flaky Tests | Zero | PASS | Zero known flaky tests in SimCore. |
| Coverage | Determinism | HIGH | `verify-determinism.test.ts` is strict. |
| TypeScript | JSDoc/TS | PASS | Project uses ES modules + JSDoc/TS. |
| CLAUDE.md | Current | PASS | Updated with Release 012 status. |

---

## The Branch Rule (Strict)

**NO DIRECT PUSHES TO MAIN FOR CODE.** 
All gameplay/system changes MUST go through a feature branch (`work/rXXX-...`) and a PR/Review process as defined in `docs/START_HERE.md`. Direct pushes to `main` are restricted to documentation updates by authorized agents.

---

## Hourglass Testing Model (Asterobia)

1. **Top (E2E/HU)**: Manual Smoke Tests + Playwright specs in `tests/smoke/`.
2. **Middle (UI/Render)**: Visual verification by Ádám.
3. **Bottom (Logic)**: `src/SimCore/__tests__/` and `mcp-server/src/__tests__/`. Mandatory 100% hash match for determinism.
