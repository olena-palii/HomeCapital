---
name: refactor
description: Refactor code while keeping observable behavior unchanged. Use for tdd, or when user asks to "refactor", "simplify", "clean up", or "improve clarity". Do NOT trigger when adding or changing feature, fixing bug, or correcting documentation.
---

# Refactor

Restructure existing code without changing observable behavior. Tests are safety net, read-only by default.

## Before starting

- [ ] Full test suite is green before starting. If not, stop and demand tests pass.
- [ ] Scope agreed (which module, which smell).

Do not start otherwise.

## Incremental loop

One small step at a time. Never bundle. For each refactor candidate:

1. Make one small structural change
2. Run tests. If behavior revealed untested → add missing tests.
3. Green → commit/stage, continue. Red → diagnose (see below).

Rules:

- Never bundle steps — smaller step > bigger step.
- If a step goes red and the cause isn't obvious, **revert and split the step**, don't press on.

**Definition of done per cycle:**

- [ ] One structural change applied
- [ ] Tests still green
- [ ] Change committed/staged

### When a test fails

Failure is information, not an obstacle. If you think the test itself is wrong, diagnose via an **independent agent** first:

- Spawn a sub-agent (`Explore` or `general-purpose`) with a self-contained prompt: the failing test output, the pre-refactor diff, and the question "is this a real regression or was test coupled to old implementation?"
- Agent returns verdict.

Then act on verdict:

- **Regression** → revert last step, pick a smaller step.
- **Test coupled to implementation** (tests *how*, not *what*) → test was bad, update it.

### What "refactor candidates" to look for

- **Duplication** → Extract function/class
- **Long methods** → Break into private helpers (keep tests on public interface)
- **Shallow modules** → Combine or deepen
- **Feature envy** → Move logic to where data lives
- **Primitive obsession** → Introduce value objects
- **Existing code** the new code reveals as problematic

### Out of scope

- Adding/changing behavior.
- Architectural redesign.

## Final report

End refactor session with a short report:

**What was refactored**: 1 sentence per change.

**Tests modified** if any and reason why.

**Untested behavior revealed** if any.

**Consider what new code reveals about existing code**

**Definition of done:** final report produced covering all four sections above.

## Checklist before finishing

- [ ] All tests green at end
- [ ] Final report written
