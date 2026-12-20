---
name: document-feature
description: Document business logic. Use when adding or changing business logic, or when the user asks to change feature documentation. Do NOT trigger for pure UI styling changes, layout tweaks, or refactors that don't change behavior.
---

# Document Feature

After implementing or modifying business logic, create or update the feature's doc at `docs/<feature-slug>.md`.

When the feature is done, move what lasts from its temporary design and plan (`docs/design/`, `docs/plans/`, ignored by git) into `docs/*.md`: the behavior, the rules, the decisions a later change needs to know. Do not link, copy or commit the temporary files; they go away with the worktree.

Prefer updating an existing doc over creating a new one. When creating a new doc, add it to the **Documentation** section index in `README.md`.

## Pick a template

- One user-visible flow → [`assets/single-capability.md`](assets/single-capability.md)
- Multiple user-visible flows → [`assets/multi-capability.md`](assets/multi-capability.md)

A **capability** is one user-visible flow (e.g. "Import", "Batch delete", "Crash recovery"). If unsure, start single; split to multi when a second flow appears.

## Building blocks

Assemble the doc from these blocks in order. Skip any block that doesn't apply.

**Purpose** *(always)* — one or two sentences on *why* this feature exists; the business problem it solves.

**Capabilities** *(multi-capability only)* — a bullet list linking each capability. One line each: `- [Name](#anchor) — one-line hook`.

**Global rules** *(when a rule applies across every capability)* — rules, defaults, and invariants that hold everywhere. A `- [ ]` checkbox list. Put them here once instead of repeating per capability.

**Shared concept** *(when a concept is reused by multiple capabilities)* — define once, reference from each capability. Example: a selection model reused by batch update / batch delete / export.

**Capability sub-block** *(one per capability)* — each has:
- **Purpose.** One line on why this capability exists.
- **Workflow.** Numbered user-facing flow, max ~6 steps. Split into `**Workflow — success.**` / `**Workflow — failure.**` when paths diverge. Inline "alternatively, …" branches are fine; if a branch grows, extract a new capability.
- **Rules.** Per-capability acceptance criteria as a `- [ ]` checkbox list. Don't restate global rules. Write `None beyond the global rules above.` if empty.

## Writing guidance

- Write from the user's perspective. Avoid component, table, or function names.
- Rules are observable outcomes a non-developer could test.
- **Don't overpromise.** Words like "sensitive", "secure", "private", "encrypted" imply protections; "always", "never" imply absolutes. Use only if the code delivers. If doc and code disagree, fix whichever is wrong.
- One flow = one goal. If a workflow exceeds ~6 steps or needs multiple "alternatively" clauses, extract a new capability.
- Business logic or UI? Ask: "Does this change what the app *does*, or only how it *looks*?" If the former, document it.

## Consistency

**One concept, one phrasing.** Two sentences expressing the same idea should read the same.

- **Repeated rules in a list** share one wording. If several columns "fall back to the default when blank", phrase each the same way.
- **Symmetric capabilities** (batch update/batch delete, create/update, success/failure) get structurally identical rules. If a clause belongs in one, it belongs in the other.
- **Shared concepts across features** (CRUD, import, export, batch ops) reuse the same capability name, workflow shape, and rule phrasing. Divergence reads as "these are different things" when they're not.
- **Reserved terms.** One word per concept; don't drift between synonyms.

Before finishing, re-read the doc and scan for near-duplicates — the same idea said two different ways is the signal to unify.
