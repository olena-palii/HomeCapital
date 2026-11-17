# Plan: Currency rules

Status: Approved (2026-11-17)

## Reference

[design-2026-11-17-19-17-currency-rules.md](../design/design-2026-11-17-19-17-currency-rules.md)

## Behaviors to test

Currency service on `memoryDb()` with the migration defaults (`tests/unit/currencies/currencies.favorite.test.ts`):

1. unfavorite of the only default returns "At least one currency must stay default" and keeps it default with priority 1 (replaces `leaves zero defaults and no renumber to do when unfavoriting the last remaining default`).
2. unfavorite of a default when two defaults remain removes it and leaves the other at priority 1.

The test `sets default=true and priority = 1 when no defaults currently exist` is removed: the defaults list can no longer be emptied.

## Also in this commit

- Docs: `docs/currencies.md` (last default cannot be removed; the empty-defaults rule of "Mark a currency as default" removed); `docs/design/user-interface.md` (no Export CSV on the Currencies page: 5.3 card, layout sketch, Data Pages intro; the roadmap item reworded and checked).

## Out of scope

- Currency export to CSV.
- The disabled star of the last default in the interface: Release 5.
