Status: Draft

# Design — [Feature name]

Status: Draft

## Problem

[1–2 sentences: what users need and why. Reference the business problem, not the implementation.]

## Public interface

`[ServiceName]` (in `electron/services/[domain].ts`):

- `[method](args): ReturnType` — [one-line behavior; ordering / sort rules / etc.].
- `[method](args): ReturnType` — [throws `[ErrorName]` when [condition]].

DTO: `[TypeName] = { [field]: [type], ... }`.

## Data model

[New / changed table `[name]`:]

| column   | type   | notes                  |
| -------- | ------ | ---------------------- |
| [column] | [TYPE] | [constraint / default] |

[Migration `[NNNN]_[slug].sql`: [what the migration does].]

## Module shape

- `electron/services/[domain].ts` — `[ServiceName]`, the public API.
- `electron/db/schema/[domain].ts` — the Drizzle table; repositories are the generic ones of `electron/db`.

[State whether a new domain is added, or which existing domain this lives under.]

## Architecture map

[None, or the module or dependency this adds to `docs/architecture/grand-capital.c4`.]

## Boundaries

- [Which rule from a related folder `README.md` applies, and how it constrains this change.]
- [Any new rule this change introduces — where it's enforced (code, DB constraint, etc.).]
