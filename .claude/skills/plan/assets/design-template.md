Status: Draft

# Design — [Feature name]

Status: Draft

## Problem

[1–2 sentences: what users need and why. Reference the business problem, not the implementation.]

## Public interface

`[ServiceName]` (in `electron/services/[domain]/`):

- `[method](args): ReturnType` — [one-line behavior; ordering / sort rules / etc.].
- `[method](args): ReturnType` — [throws `[ErrorName]` when [condition]].

DTO: `[TypeName] = { [field]: [type], ... }`.

## Data model

[New / changed table `[name]`:]

| column       | type     | notes                       |
|--------------|----------|-----------------------------|
| [column]     | [TYPE]   | [constraint / default]      |

[Migration `[NNNN]_[slug].sql`: [what the migration does].]

## Module shape

- `electron/services/[domain]/[ServiceName].ts` — public API.
- `electron/db/[domain]/[RepositoryName].ts` — Drizzle (SQL) only.

[State whether a new domain folder is added, or which existing domain this lives under.]

## Boundaries

- [Which rule from a related folder `README.md` applies, and how it constrains this change.]
- [Any new rule this change introduces — where it's enforced (code, DB constraint, etc.).]
