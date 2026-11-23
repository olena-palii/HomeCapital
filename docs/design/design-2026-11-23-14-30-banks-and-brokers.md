# Design: Banks & Brokers

Status: Approved (2026-11-23)

## Problem

Money is held in banks, at brokers, and in cash, and dividends are paid through brokers, but the app knows only a fixed
list of broker codes and a free-text name on each balance. The user needs one list of banks and brokers of their own,
balances that belong to an institution and an account, and a total balance that counts every account once.

## Public interface

Every record table follows the existing record pattern (see [electron/README.md](../../electron/README.md)). Only what
differs is written here. Behavior rules are in [institutions.md](../institutions.md), [balances.md](../balances.md),
and [dividends.md](../dividends.md).

### Institutions (replaces the `brokers` catalog)

`InstitutionService` (`electron/services/institutions.ts`), an `ImportService`:

- `kind`: `cash | bank | broker`. The built-in Cash (`CASH_INSTITUTION_ID = 0`, kind `cash`) works like the built-in
  Unknown category: hidden from list, filters, export, and batch actions; cannot be changed or deleted
  (`Cash is an immutable built-in institution`); its name is taken (`Cash is a built-in institution name`).
- `name`: required, unique like category names. `code`: of a broker only; required for a
  broker (`Code is required`), stored in capitals, unique. A bank stores no code, in create, update, and import.
- `update` keeps the kind while records need it. A broker with dividends answers
  `<code or name> has dividends, so it must stay a broker.` Services whose records need a kind register themselves
  with `addRecordsSource(kind, has)`.
- `delete` and `batchDelete` keep institutions that records point at and report them, like categories.
- `choices(kinds?: InstitutionKind[]): InstitutionDto[]`: Cash first when its kind is asked for, then A→Z by name.
- `find(ref)`: the institution of an id, a code, or a name, ignoring case; a code wins over a name.
- `institutionIdField(name, institutions)`: the field of a record that points at an institution. Lists, export, and
  import name the institution by its code, or by its name when it has no code.

First-launch seed (`electron/db/seed/institutions.csv`): `Interactive Brokers, IBKR, broker`. Cash ships in the
migration.

### Balances

`BalanceService`:

- `name` and `cash` are removed. New fields: `institution_id` (default Cash; import finds it by name or code and adds
  a missing one as a bank), `account_type` (`account | card`, optional), `last_four` (exactly 4 digits, optional;
  `Last four digits must be 4 digits`).
- Rows listed in a default currency carry `institution_name` and `institution_kind`.
- `options('institution_id')`: the ids of the institutions of every balance.
- Search also matches the name of the institution.
- Sorting by institution orders balances by the name of the institution.
- Summary: an account is an institution and an original currency. Per account, the balances of its latest date in the
  period are summed; the period starts on January 1 of the year of its end; with no date range it is the latest year
  that has balances. `count` is the number of accounts, `unconverted` the number of accounts with an unconverted
  amount.
- `duplicateKey`: date, institution, original amount and currency, account type, last four, description.

### Dividends

`DividendService`:

- `broker` (a catalog code) becomes `broker_id`, an `institutionIdField`. The institution must be of kind `broker`
  (`Broker must be a broker`), in create, update, batch update, and import.
- `options('broker_id')`: the ids of the brokers of every dividend.
- Sorting by broker orders dividends by the code of the broker.
- `hasBroker(id)`: registered as the records source that keeps the kind of a broker.

### IPC

`window.api.institutions`: `list`, `get`, `create`, `update`, `delete`, `batchDelete`, `export`, `import`, `choices`.
`window.api.brokers` is removed.

## Data model

| Table           | Change                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `institutions`  | new: `code` (unique, nullable), `name` (unique), `kind`; Cash row with id 0                         |
| `brokers`       | dropped                                                                                             |
| `dividends`     | `broker` → `broker_id` → `institutions`                                                             |
| `balances`      | drop `name`, `cash`; add `institution_id` → `institutions` (default 0), `account_type`, `last_four` |
| `balances_list` | view also joins `institutions`: `institution_name`, `institution_kind`                              |

One migration, `0010_banks_and_brokers.sql`. There are no real users yet, so it rebuilds `dividends` and `balances`
without moving their rows and clears their converted amounts.

## Module shape

```
electron/
  db/schema/institutions.ts          # new; brokers leaves catalogs.ts
  db/seed/institutions.csv           # new
  services/institutions.ts           # new
  services/balances.ts, dividends.ts # changed
src/
  pages/InstitutionsPage.tsx         # new: Accounts → Banks & Brokers
  pages/institutions.ts              # new: kind icons and names, institutionOption
  pages/KindIcon.tsx                 # new: the icon of a kind with its tooltip
  pages/BalancesPage.tsx, DividendsPage.tsx
  components/base/MultiSelect.tsx, SearchSelect.tsx   # options take an icon and an emphasized row
  layout/menu.ts                     # new section Accounts: Balances, Banks & Brokers
```

No new domain folder.

## Changes against the code of pull request 24

This release takes the Institutions and Balances by institution items of pull request 24 and changes them as follows.

1. Import statement is not part of this release: the row button, `statementFormats`, and the `rowActions` of
   `DataPage` and `DataTable` come with the release that imports statements.
2. The message that keeps a broker names only dividends, the one kind of record this release has.
3. Balance search matches the institution name in the list query itself. The service no longer loads every matching
   balance to build a list of ids.
4. Sorting balances by Institution orders them by institution name, and dividends by Broker by the code of the
   broker, not by the order institutions were added.
5. `institution-options.ts` becomes `src/pages/institutions.ts` and `institution-kinds.tsx` becomes
   `src/pages/KindIcon.tsx`, each named after what it holds.
6. `DataPageConfig.batchUpdate` is optional; the Banks & Brokers page leaves it out instead of passing a function
   that always fails.
7. `ToggleGroup` takes a `label` and `required` and is then a form field, shown in the gallery. The Kind field of
   the Add / Edit Institution dialog uses it instead of a label written in the page.
8. `MultiSelect` and `SearchSelect` share one type, `OptionMark`, for the `icon` and `emphasized` of an option.
9. `BalanceService.list` has named option and result types, `BalanceListOptions` and `BalanceListResult`. The
   institution columns of the view are narrowed for the core service in one place, the constructor.
10. Only a broker has a code, and it needs one. The Add / Edit Institution dialog shows it as Ticker Code when the kind is Broker; a
    field reads the other values of its form through `FieldControl.values`.
11. Balances and Banks & Brokers are in a menu section of their own, Accounts.

## Boundaries

- [electron/README.md](../../electron/README.md): the institution name and kind of a balance come from the view; lookups
  across services go through `ForeignIdField`; services are wired only in `createServices`.
- New rule: user-editable institutions ship as a seed; only Cash is in the migration.
- [src/README.md](../../src/README.md): changed base components are shown in the gallery.
- user-interface.md: 1.6 Icon Reference, the menu, 5.7 Balances, 5.8 Dividends, and the new 5.11 Banks & Brokers.
