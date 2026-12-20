---
name: plan
description: Turn an aligned idea into a temporary design and work plan for this project. Use after grill-me reaches consensus, or when the user asks to "plan", "design", or "write a plan for X". Writes design and plan docs, then offers to hand off to tdd. Do NOT trigger for pure refactors, bug fixes in UI, or documentation updates.
---

# Plan

Turn idea into two working files: design doc (architecture, expected behavior), plan doc (the work plan step-by-step).

Both are temporary. `docs/design/` and `docs/plans/` are ignored by git: the files live in the worktree of the feature, are never committed, linked or reviewed in a pull request, and go away with the worktree. What lasts goes into the feature docs (`docs/*.md`) through `document-feature` when the feature is done.

## Before starting

- [ ] Idea is aligned. If not, stop and ask for `grill-me` first.
- [ ] README of every folder the change touches has been read — authoritative for structure, boundaries, and extension rules. Do not duplicate their content; cross-reference instead.
  - `electron/README.md` if main process
  - `src/README.md` if renderer

Do not start otherwise.

## 1. Design doc

Capture the architecture. Keep it tight — aim for a senior engineer reading it cold in 5 minutes. Clarify anything unresolved before writing, do not leave open questions.

Path: `docs/design/design-YYYY-MM-DD-HH-mm-<slug>.md`.
Template: [design-template.md](assets/design-template.md).

Sections:

- `Status: Draft` at the top.
- **Problem.** 1–2 sentences: what and why.
- **Public interface.** The shape service callers will see: method signatures, DTOs, error modes. This is what tests will pin.
- **Data model.** New/changed tables/columns. If changed, note the migration.
- **Module shape.** Where code lives (`electron/services/<domain>.ts`, `electron/db/schema/<domain>.ts`, a folder of `src/pages/` or `src/components/`). Flag if new domain added.
- **Architecture map.** Whether the change adds a module or a dependency between modules. If it does, name the change to `docs/architecture/grand-capital.c4`; the model and its pictures are updated in the same commit ([docs/architecture.md](../../../docs/architecture.md)).
- **Boundaries.** Which rules from related folder `README.md` apply; any new rule introduces.

Apply these lenses while drafting:

- Design for [deep modules](references/deep-modules.md) — small public interface, complexity hidden inside.
- Design for [testability](references/interface-design.md) — accept dependencies, return results, keep surface area small.
- At system boundaries, design for [mockability](references/designing-for-mockability.md).

**Definition of done:** design doc is created with `Status: Draft`.

## 2. Approve design

Show the design draft (path + contents) and ask to confirm. Apply edits they request; loop until they approve.

On approval, set `Status: Approved (YYYY-MM-DD)` in design file. Do not commit it. Do not create plan before this.

**Definition of done:** design doc has `Status: Approved`.

## 3. Plan doc

Executable work plan in the order you want it built. Clarify anything that might force re-plan mid-implementation before the plan is created.

Path: `docs/plans/plan-YYYY-MM-DD-HH-mm-<slug>.md`.
Template: [plan-template.md](assets/plan-template.md).

Sections:

- `Status: Draft` at the top.
- **Reference.** Link design doc.
- **Behaviors to test.** Ordered list. Each = observable outcome phrased as test name (e.g. `returns empty list when no accounts exist`), followed by the test file that owns it. First = thinnest behavior that proves the path works end-to-end. Assign owners by [test ownership](references/test-ownership.md).
- **Out of scope.** What user said NOT to build now.

Keep behaviors small. If a line reads like "implement the whole feature", split it. Drop a behavior that an existing test or another line already owns.

**Definition of done:** plan doc is created with `Status: Draft`.

## 4. Approve plan

Show the plan draft (path + contents) and ask to confirm. Apply edits they request; loop until they approve.

On approval, set `Status: Approved (YYYY-MM-DD)` in plan file. Do not commit it.

**Definition of done:** plan doc has `Status: Approved`.

## Checklist before finishing

- [ ] Design doc has `Status: Approved`, in `docs/design/`, not committed
- [ ] Plan doc has `Status: Approved`, in `docs/plans/`, not committed
- [ ] User asked whether to hand off to `tdd`
