# Design: Currency rules

Status: Approved (2026-11-17)

## Problem

The interface needs at least one default currency: the header currency selector lists the defaults, and the star of the last one is disabled ([user-interface.md 5.3](user-interface.md#53-currencies)). The backend lets the last default be removed, leaving the defaults list empty.

## Public interface

### `CurrencyService.unfavorite` (`electron/services/currencies.ts`)

```ts
/** Fails, changing nothing, when the currency is the only default. */
unfavorite(id: number): Status;
```

- The only default currency stays default: `{ ok: false, issues: [{ message: 'At least one currency must stay default' }] }`.
- Every other case is unchanged: a non-default currency is a no-op success, an unknown id fails with `Not found id=<id>`, any other default is removed and the rest renumbered.

```ts
// defaults: EUR
currencies.unfavorite(eurId); // { ok: false, issues: [{ message: 'At least one currency must stay default' }] }
currencies.unfavorite(gbpId); // { ok: true }, GBP is not default
```

### Errors (`electron/services/core/errors.ts`)

```ts
export const errorLastDefault = 'At least one currency must stay default';
```

## Data model

No changes. The migration starts with four defaults (`EUR`, `USD`, `UAH`, `CZK`), so the defaults list is never empty.

## Module shape

- `electron/services/currencies.ts`: `unfavorite`.
- `electron/services/core/errors.ts`: `errorLastDefault`.

No new domain. The IPC contract is unchanged.

## Boundaries

- [electron/README.md](../../electron/README.md): the service checks the rule; no DB constraint.
- Docs: [docs/currencies.md](../currencies.md) "Remove a currency from defaults": the last remaining default cannot be removed and the error says at least one currency must stay default; "Mark a currency as default" drops the rule for an empty defaults list, which can no longer happen. [user-interface.md](user-interface.md): the Currencies page has no Export CSV button and no export file (5.3 card and layout sketch, and the example in the Data Pages intro); the roadmap item reads "The last default currency cannot be removed from the defaults" and is checked.
