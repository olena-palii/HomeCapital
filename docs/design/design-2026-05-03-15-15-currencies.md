Status: Approved (2026-05-03)

# Design: Currencies

Status: Approved (2026-05-03)

## Problem

Users need a fixed catalog of world currencies and a small subset they consider "default" (favourites) presented in a chosen order. Future features (balances, reports) will pick from this catalog and convert non-default transaction amounts to a balance's default currency. This design covers only the catalog and the favourite/order machinery; conversion and balance integration are out of scope.

## Public interface

`CurrencyService` (in `electron/services/currencies.ts`):

- `list(options?)` — inherited from `ReadService` without override. Signature is auto-derived by the framework from the declared `fields` and `searchColumns`, yielding `{ default?: 'yes' | 'no' | 'all', search?, page?, size?, sortBy?, sortOrder? } => ListResult<CurrencyDto>`. `search` filters by `code`, `name`, or `symbol` (case-insensitive, partial match). `default` filters by default state via the standard `BooleanField` path: `'yes'` returns rows where `default = true`, `'no'` returns rows where `default = false`, `'all'` (or omitted) returns everything. Default order is `priority ASC NULLS LAST, code ASC` — defaults first by priority, then non-defaults alphabetically. Callers can override the primary sort via `sortBy`/`sortOrder`; the default chain remains as tie-breaker. Search and `default` filters compose with each other and with sort.
- `favorite(id): Status` — promotes a currency to default, setting `default = true` and `priority = max(priority) + 1` (or `1` if no defaults exist). No-op success when already default. Returns `errorNotFound` issue when id is unknown.
- `unfavorite(id): Status` — sets `default = false` and `priority = NULL`, then renumbers remaining defaults to stay dense `1..N-1`. No-op success when not default. Returns `errorNotFound` issue when id is unknown.
- `moveUp(id): Status` — swaps `priority` with the default neighbour above (`default` stays `true` on both rows). No-op success when already top, when not a default, or when there is no neighbour. Returns `errorNotFound` issue when id is unknown.
- `moveDown(id): Status` — swaps `priority` with the default neighbour below (`default` stays `true` on both rows). No-op success when already bottom, when not a default, or when there is no neighbour. Returns `errorNotFound` issue when id is unknown.

Last-remaining-default is not guarded at service level; UI disables the unfavorite button when only one default remains.

`Status = { ok: true } | { ok: false; issues: Issue[] }` — exported from `service.ts`. Used for command-style mutations that do not need to return a row.

`CurrencyDto = InferSelectModel<typeof currencies>` — `{ id, created_at, code, name, symbol, default, priority }`.

## Data model

New table `currencies`:

| column     | type                  | notes                                                       |
|------------|-----------------------|-------------------------------------------------------------|
| id         | INTEGER PK            | auto-increment, from `baseTable`                            |
| created_at | INTEGER               | unix seconds, from `baseTable`                              |
| code       | TEXT NOT NULL         | unique, exactly 3 chars, uppercase                          |
| name       | TEXT NOT NULL         | unique, max 100 chars                                       |
| symbol     | TEXT NOT NULL         | not unique, max 8 chars                                     |
| default    | INTEGER NOT NULL      | boolean (drizzle `mode: 'boolean'`), default `false`        |
| priority   | INTEGER               | nullable, no default, no unique constraint                  |

Invariant: `default = true ⇔ priority IS NOT NULL`. The four mutations on `CurrencyService` are the only writers and are responsible for keeping both columns in sync. Non-null priorities are dense `1..N` where N is the number of defaults.

The combined order in `list` is `priority ASC NULLS LAST, code ASC`. Ties in priority are broken deterministically by `code ASC`, so no UNIQUE constraint is needed on `priority`.

The `default` column lets the `default` filter on `list` reuse the existing `BooleanField` machinery (which emits equality conditions like `default = 1`). Without this column, filtering by default state would have required adding nullability-aware predicates to the generic `FilterOptions`, which is a heavier extension for a single use case.

Migration `0001_seed_currencies.sql`:
- Creates the `currencies` table.
- Seeds approximately 155 rows from ISO 4217 (active national and fund currencies; metals, SDR, test code, and unit codes excluded).
- Marks four rows with inline `default = true` and `priority`: EUR=1, USD=2, UAH=3, CZK=4. Other rows use `default = false` and `priority = NULL`.
- Generated once by `scripts/generate-currency-seed.ts`, which dev-installs `currency-codes` (uninstalled after generation) and merges its data with a hand-curated symbol map covering the ~25 most common currencies (fallback `symbol = code` for the long tail).
- The intermediate JSON consumed by the script holds only ISO catalog data (`code`, `name`, `symbol`). The "which rows are default and in what order" decision lives in the script as a `DEFAULT_ORDER = ['EUR', 'USD', 'UAH', 'CZK']` constant — applied during SQL emission, not stored in the JSON. This keeps the JSON re-generatable from upstream sources without losing the editorial choice.

## Module shape

Generic refactor in `electron/services/core/service.ts`: split the existing `Service<>` abstract class into three layers without behaviour changes for Categories.

- `ReadService<TRow, TFields>` — `get`, `list`, plus filter/sort/format helpers and the `defaultSort`, `searchColumns`, `fields` declarations.
- `CrudService<TRow, TInsert, TFields>` extends `ReadService` — `create`, `update`, `batchUpdate`, `delete`, `batchDelete`, plus `toRepoSelection`, `createSchema`, `updateSchema`.
- `ImportService<TRow, TInsert, TFields>` extends `CrudService` — `import`, `export`, plus `importSchema`.

`CategoryService` becomes `extends ImportService` (one-line rename, existing tests should pass unchanged).

`CurrencyService` extends `ReadService` with `fields = { default: new BooleanField('default').optional() }` (filter-relevant only; the catalog has no editable fields), `searchColumns = ['code', 'name', 'symbol']`, and `defaultSort = [{ column: 'priority', order: 'asc', nulls: 'last' }, { column: 'code', order: 'asc' }]`. `list` and `get` are inherited unchanged; the four mutation methods (`favorite`, `unfavorite`, `moveUp`, `moveDown`) are the only additions. Each mutation uses the injected `Repository` for sequential `find` plus `update` calls and writes both `default` and `priority` together to preserve the invariant. No transaction wrapping; single-writer SQLite makes the multi-statement sequences safe.

Supporting changes:

- `electron/db/repository.ts`: `SortSpec<T>` gains optional `nulls?: 'first' | 'last'`.
- `electron/db/drizzle.ts`: `orderByClauses` threads `nulls` into Drizzle's `.nullsFirst()` / `.nullsLast()`. Backwards-compatible (Categories does not pass `nulls`).
- `electron/services/core/fields.ts`: `StringField` constructor gains optional `minLength?: number`. Default `1` for the mandatory variant (preserves the current `errorRequired` message). For optional, no min unless explicitly set; when set, the min applies only when a value is provided. New `errorMinLength` helper in `errors.ts`.
- New module `electron/db/schema/currencies.ts`, re-exported from the schema barrel.
- New module `electron/services/currencies.ts`, re-exported from the services barrel.
- One-off `scripts/generate-currency-seed.ts` (run locally, output committed).

No new domain folder. `electron/services/` already holds flat per-domain files (Categories follows the same pattern).

## Boundaries

- Follows the existing rule from `electron/README.md`: services never touch SQL directly. The four mutations call `repository.find` and `repository.update`, never raw drizzle.
- Follows the rule that `<Domain>Service` extends a generic base. `CurrencyService` extends `ReadService`, the read-only flavour of the same generic.
- Introduces a new convention: read-only catalog entities extend `ReadService` directly, never `CrudService` or `ImportService`. Enforced at the type level — methods that don't exist on the parent can't be called on the child.
- `Status` joins `Result<T>` as a sibling return type for command-style mutations. New entities that need to return command outcomes without a row should prefer `Status`.
- Unicode-aware `lower()` (set up in `createDb`) already covers case-insensitive search across `code`, `name`, and `symbol`. No new SQLite override needed.
- Migration file is the single source of truth for seed data. The `currency-codes` package is a development-time input only and is not shipped at runtime.
