# Design: Record pages

Status: Approved (2026-11-22)

## Problem

Incomes, Dividends, Taxes, Commissions, and Balances are data pages of the same kind as Expenses: dated records with an original amount and currency, converted into the header's currency, with a total. Built one by one they would each copy Expenses with its own small differences. This design fixes one way to build such a page, the shared parts every one of them uses, the catalogs they need (countries, brokers), and the specifics of each page, so the pages can be built in parallel and come out the same.

## Terms

- **Record page**: a data page whose table is a convertible table (`date`, `original_amount`, `original_currency`), listed through `ConvertedService`, with a total block. Expenses, Incomes, Dividends, Taxes, Commissions, Balances.
- **Common fields**: Date, Original Amount, Original Currency, Description. Every record page has them, with the rules of Expenses ([user-interface.md 5.1](user-interface.md#51-expenses)): date from 1999-01-01 to today, amount 0 or more, currency from every currency, description up to 500 characters.
- **Own fields**: the other fields of a page, listed in its spec below.
- **Catalog**: a fixed list provided by the app that the user cannot change and that has no page: countries, brokers. Like currencies, it ships in a migration.

## The recipe

A record page `<domain>` (plural, as the menu: `incomes`, `dividends`, `taxes`, `commissions`, `balances`) is made of exactly these parts, named this way:

| Part            | Where                                         | What it holds                                                                                        |
| --------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Table           | `electron/db/schema/<domain>.ts`              | `convertibleTable('<domain>', { own columns, description })`, `<domain>_converted`, `<domain>_list`  |
| Service         | `electron/services/<domain>.ts`               | `<Domain>Service extends ConvertedService`: `fields`, `searchColumns`, `batchFields`, `duplicateKey` |
| Wiring          | `electron/services/services.ts`               | built in `createServices`, added to `YearService` and to `RateService.addRecordsSource`              |
| IPC             | `electron/ipc/contract.ts`                    | `<domain>: [...converted]`, plus `'options'` when the page has an options filter                     |
| Page            | `src/pages/<Domain>Page.tsx`                  | `recordPage({...})` with the own columns, filters, fields, bulk fields, and import fields            |
| Routing         | `src/App.tsx`                                 | `data/<domain>` with a data year renders `<DomainPage scope onWrite />`, like Expenses               |
| Unit tests      | `tests/unit/<domain>/`                        | the own fields' rules, `duplicateKey`, `batchFields`, search, filters, export columns; one tracer    |
| Component tests | `tests/component/pages/<Domain>Page.test.tsx` | columns, own filters, own fields, bulk, import fields through `installFakeApi`                       |
| Feature doc     | `docs/<domain>.md`                            | business rules, through the `document-feature` skill, shaped like `docs/expenses.md`                 |
| Page card       | `docs/design/user-interface.md` 5.x           | the card, written from the spec below                                                                |

Behavior every record page shares is tested once, through Expenses, and is not tested again per page. A page's tests cover its own fields and settings and one tracer (create, list in a default currency with the summary, export) that proves the wiring.

## Public interface

### Backend: shared parts (`electron/services/core/`)

```ts
// converted.ts
/** Date, Original Amount, Original Currency: the fields of every convertible table, with the rules of Expenses. */
export function convertibleFields(
  currencyCodes: readonly string[],
  now: () => Date,
): {
  date: DateField;
  original_amount: NonNegativeNumberField;
  original_currency: CurrencyCodeField;
};

/** Description of every record: optional, up to 500 characters. */
export function descriptionField(): StringField;

// fields.ts, on every field
/** Optional, with the value create and import write when it is left out; update keeps the stored value. */
default(value: unknown): this;

export type ListSummary = {
  totalAmount: number;
  currency: string;
  unconverted: number;
  /** What the total counts when it is not the matching records: the balances of Balances. */
  count?: number;
};

export abstract class ConvertedService<TRow, TInsert, TFields> {
  /** Fields that make two imported records the same; rows already stored are counted, as for expenses. */
  protected abstract duplicateKey: readonly (keyof TInsert & keyof TFields)[];
  /** Columns `options` answers for; none by default. */
  protected optionColumns: readonly (keyof TRow & string)[] = [];

  /** The import write of every record table: inserts the rows not already stored (the counting of `ExpenseService.freshRows`). */
  protected write(rows: TInsert[], onDuplicate: DuplicatePolicy): WriteCounts<TRow, TInsert>;

  /**
   * Distinct values of an option column over every row of the table, whatever its year or filters, A→Z as text
   * sorts (`sort_key`); a column not in `optionColumns` gives an empty list.
   */
  options(column: string): string[];

  /** The summary of `list`: the sum and the unconverted count of the matching rows. A service may count otherwise. */
  protected summary(filter: FilterOptions<TRow & ConvertedColumns>, currency: string): ListSummary;
}
```

`ExpenseService` moves onto these parts with no change of behavior: its `write`, `freshRows`, and `signature` become `ConvertedService.write` with `duplicateKey = DUPLICATE_KEY`, its date, amount, currency, and description fields come from `convertibleFields` and `descriptionField`.

```ts
// fields.ts
/** Code of a catalog row (country, broker): trimmed and upper-cased; a code not in the catalog is "Unknown {name}: {code}". */
export class CatalogCodeField extends Field {
  constructor(name: string, codes: readonly string[]);
}

/** Stock ticker: trimmed and upper-cased, 1-6 letters or digits, then optionally `.` or `-` and 1-4 letters or digits. */
export class TickerField extends Field {
  constructor(name: string);
}
```

- `CatalogCodeField` errors: "{Name} is required" when required and empty, "Unknown country: XX". It filters with `toRepoOneOf` like `CurrencyCodeField`, imports the code ignoring case, exports the code, and sorts as stored.
- `TickerField` pattern `^[A-Z0-9]{1,6}([.-][A-Z0-9]{1,4})?$` (AAPL, BRK.B, VOW3.DE, RDS-A); error "Invalid stock: BRK B. Expected format: AAPL". Imported cells are read ignoring case; it sorts as stored.

```ts
// categories.ts (core)
/** A category table with a built-in Unknown (id 0): hidden from lists and filters, never changed or deleted, its name taken. */
export abstract class CategoryServiceBase<
  TRow extends { id: number; name: string },
  TInsert,
  TFields,
> extends ImportService<TRow, TInsert, TFields> {
  /** Every category by name, then Unknown: the Category field of the records. */
  choices(): TRow[];
}
```

`CategoryService` keeps its public interface and extends `CategoryServiceBase`; `UNKNOWN_CATEGORY_ID = 0` is the id of Unknown in every category table.

### Backend: catalogs and new services

```ts
// electron/services/catalogs.ts
export type CatalogDto = { id: number; code: string; name: string /* base columns */ };

/** A fixed catalog: read only, A→Z by code; searched by code and name. Countries and brokers are two instances. */
export class CatalogService extends ReadService<CatalogDto, CatalogInsert, {}> {
  /** Every code, for the fields of the records that point at the catalog. */
  codes(): string[];
}
```

`createServices` returns `countries` and `brokers` (both `CatalogService`), `incomeCategories` (`IncomeCategoryService extends CategoryServiceBase`), and `incomes`, `dividends`, `taxes`, `commissions`, `balances` (each `<Domain>Service extends ConvertedService`).

IPC (`ipc/contract.ts`):

```ts
const converted = [...crud, 'originalCurrencies'] as const;

export const methods = {
  // ...existing
  incomeCategories: [...crud, 'choices'],
  countries: ['list'],
  brokers: ['list'],
  incomes: [...converted],
  dividends: [...converted, 'options'],
  taxes: [...converted, 'options'],
  commissions: [...converted],
  balances: [...converted, 'options'],
};
```

### Balances summary

`BalanceService` overrides `summary`: the total is the sum of the latest value of every balance up to the end of the shown period.

1. Take the matching rows of the list in the chosen currency (filters, search), with the lower bound of the date range dropped; the upper bound stays (All: no bound).
2. Group them by `name`, compared by its match key (trimmed, ignoring case, singular or plural).
3. In each group keep the row with the latest date, then the highest id.
4. `totalAmount` is the sum of their converted amounts, `unconverted` the number of them without one, `count` the number of groups.

Example: Bank A 2023-05 1,000, Bank A 2024-03 1,200, Bank B 2023-11 500. Year 2024: 1,200 + 500 = 1,700. Year 2023: 1,000 + 500 = 1,500. All: 1,700. With the month March 2024: 1,200 + 500. The rows are read with `readRepository.export` and folded in the service.

### Renderer: shared parts (`src/pages/data/records.tsx`, `src/pages/data/options.ts`)

What every record page shares moves out of `ExpensesPage.tsx` into these modules; `ExpensesPage` is rewritten on them with no change of behavior, and its tests pass unchanged.

```ts
// records.tsx
/** Filters every record page has: Months first, Original Currency last. */
export type CommonFilter = { month: Month; original_currency: string[] };
/** Values every record page has, as the form holds them. */
export type CommonValues = { date: string; original_amount: string; original_currency: string; description: string };
/** Lists every record page loads. */
export type CommonChoices = { currencies: { code: string; name: string }[]; originalCurrencies: string[] };
/** The backend of a record page: a `window.api` service of a convertible table. */
export type RecordApi = { list; create; update; batchUpdate; batchDelete; export; import; originalCurrencies };

export type RecordPageSpec<TApi extends RecordApi, TOwnFilter, TOwnValues, TOwnChoices> = {
  /** The backend, looked up on each call: `() => window.api.incomes`. */
  api: () => TApi;
  title: string;
  /** Label of the total block, and the noun of its scope line when it does not count records. */
  total: { label: string; noun?: string };
  recordName: string;
  fileName: string;
  /** Columns in table order; `parts` gives Date, Amount, Currency, and Description. */
  columns: (parts: RecordColumns<Row>) => Column<Row>[];
  /** Own filters, shown between Months and Original Currency; `query` when they do not go to the backend as they are. */
  filters: { defaults: TOwnFilter; render: FilterRender<TOwnFilter>; query?: (filters: TOwnFilter) => object };
  /** Fields in dialog order; `parts` gives Date, Amount + Currency (one row, an array), and Description. */
  fields: (parts: RecordFields<Values, Choices>) => FormFields<Values, Choices>;
  /** Own values of a row, and the own values the backend takes in another form; `toInput` returns only those. */
  own: { valuesOf: (row: Row) => TOwnValues; toInput: (values: Partial<TOwnValues>) => Record<string, unknown> };
  /** Own lists to load. */
  choices?: { [K in keyof TOwnChoices]: () => Promise<TOwnChoices[K]> };
  /** Bulk fields in dialog order, common ones included by id. */
  bulk: BulkField<Values, Choices>[];
  /** Import fields after Date, Original Amount, Original Currency, which every page requires; `optional` in wizard order, `description` included. */
  import: { required: (keyof TOwnValues & string)[]; optional: (keyof Values & string)[] };
};

/** A record page's config: list, query, scope, totals, common columns, fields, filters, and import aliases filled in. */
export function recordPage<TApi, TOwnFilter, TOwnValues, TOwnChoices>(spec: RecordPageSpec<...>): DataPageConfig<...>;

// options.ts
/** Options of catalog SearchSelects: the code, its name after it; the used codes first, then the others, each A→Z by code. */
export function catalogOptions(items: { code: string; name: string }[], used: string[]): SearchOption[];
/** Labels of an enum, for its toggle group, its Select, and its table cells. */
export function enumOptions<T extends string>(labels: Record<T, string>): SelectOption<T>[];
/** Choices of a Yes / No filter. */
export const yesNoAll: SelectOption<'all' | 'yes' | 'no'>[];
```

`recordPage` fills in, the same for every page:

- `list` and every write through `spec.api()`, looked up on each call.
- `query`: the year or the month of the year as `date_from` / `date_to`, `currency` from the scope, `original_currency`, and the own filters through `filters.query`. `forYear`: All sets Months to All.
- Choices `currencies` (every currency, the default ones first in default order, then A→Z) and `originalCurrencies`, reloaded after writes.
- Months filter (hidden for All) and Original Currency filter (hidden while there are no records), around the own filters.
- Default sort Date descending; `rowName` the date, the original amount and currency.
- Common columns: Date (`date`), Amount and Currency (`amount`, `text`, with their `original`, `exportHeader`, `shortHeader`), Description (`longText`).
- Common fields: Date (Today), Original Amount (empty, `0.00`) and Original Currency (`SearchSelect`, EUR) in one row, Description (`TextArea`, "Enter description...").
- `valuesOf` / `toInput` of the common values, joined with `own`.
- Import: Date, Original Amount, Original Currency required; aliases `original_amount: ['Amount']`, `original_currency: ['Currency']`.

`TotalBlock` gets `noun?: string` (default "matching record") for its scope line and its warning; `DataPage` shows `summary.count ?? total` and passes `config.total.noun`.

## Data model

One migration creates every table of this design, so the pages can be built in parallel without migrations of their own. It is generated by `npm run db:generate` from the schema files, plus hand-written statements in the same file for the catalog rows and the Unknown income category.

`enums.ts`:

```ts
export const taxTypes = ['tax', 'social', 'medical', 'military', 'other'] as const;
export const commissionTypes = ['atm', 'investment', 'banking', 'other'] as const;
```

`transactionTypes` and `categories.type` are removed ([Categories](#categories-lose-type)).

| Table               | Columns besides the base and convertible ones                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `countries`         | `code` text not null unique (ISO 3166-1 alpha-2), `name` text not null (English short name)                                    |
| `brokers`           | `code` text not null unique, `name` text not null                                                                              |
| `income_categories` | `name` text not null unique, `color` text not null default `#2563eb`                                                           |
| `incomes`           | `category_id` integer not null → `income_categories.id`, `description` text                                                    |
| `dividends`         | `broker` text not null → `brokers.code`, `stock` text not null, `description` text                                             |
| `taxes`             | `country` text → `countries.code` (null: no country), `type` text enum `taxTypes` not null default `other`, `description` text |
| `commissions`       | `type` text enum `commissionTypes` not null default `other`, `description` text                                                |
| `balances`          | `name` text not null, `cash` integer boolean not null default false, `description` text                                        |

Every record table also gets `<domain>_converted` (`convertedTable`) and `<domain>_list` (`convertedView`).

Rows written by the migration, with `origin = 'preloaded'`:

- `countries`: every officially assigned ISO 3166-1 alpha-2 code (249) with its English short name.
- `brokers`: `IBKR`, `Interactive Brokers`.
- `income_categories`: id 0, `Unknown`, `#d1d5db`.

### Categories lose Type

Taxes and Commissions have their own types, so the expense category Type (`expenses`, `taxes`, `commissions`) goes: the column is dropped in the same migration, and the Categories page loses its Type column, filter, field, bulk field, and import field. The seed `categories.csv` loses its `type` column. user-interface.md 5.2 and `docs/categories.md` follow.

## Page specs

Columns are in table order. "Common" means the common part with the rules above. Every page: year-dependent, default sort Date newest first, no delete constraints, export file `<domain>-{year}-{today}.csv` / `<domain>-{today}.csv`, search on Date, Original Amount, Description plus what the spec adds.

### Incomes

| Property       | Value                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| Record name    | Income                                                                                                              |
| Total          | "Total incomes"                                                                                                     |
| Columns        | Date, Amount, Currency, Category (badge, sort by `category_id`), Description                                        |
| Filters        | Months, Categories (multi-select A→Z), Original Currency                                                            |
| Fields         | Date, Original Amount + Original Currency, Category (Select of `incomeCategories.choices()`, required), Description |
| Bulk           | Date, Original Currency, Category (the first in the list), Description                                              |
| Import         | Required: common. Optional: Category, Description. Unknown name creates a category; blank gives Unknown.            |
| Service fields | `category_id: ForeignIdField(incomeCategories, 'name').autoCreate().importDefault(UNKNOWN_CATEGORY_ID)`             |
| `duplicateKey` | date, original_amount, original_currency, category_id, description                                                  |

### Income Categories

A page like Categories, in the EARNINGS section after Incomes: menu label "Categories", page title "Income Categories", icon `Tag`, id `data/income-categories`. Not year-dependent, no total.

| Property    | Value                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------ |
| Record name | Income category (in texts: "income category")                                                                      |
| Columns     | Color, Name                                                                                                        |
| Filters     | None                                                                                                               |
| Fields      | Color (`#2563eb`), Name (required, up to 100, unique ignoring case)                                                |
| Bulk        | Color                                                                                                              |
| Delete      | "Cannot delete N income category/categories: Name1, Name2. Categories with related incomes cannot be deleted. ..." |
| Import      | Required: Name. Optional: Color                                                                                    |
| Export file | `income-categories-{today}.csv`                                                                                    |

Unknown follows the rules of the expense Unknown ([Categories](../categories.md#unknown-category)).

### Dividends

| Property       | Value                                                                                                                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Record name    | Dividend                                                                                                                                                                                                    |
| Total          | "Total dividends"                                                                                                                                                                                           |
| Columns        | Date, Broker (code, `text`), Stock (`text`), Amount, Currency, Description                                                                                                                                  |
| Filters        | Months, Stocks (multi-select of `options('stock')`), Original Currency                                                                                                                                      |
| Fields         | Date, Broker (SearchSelect of brokers, the used ones first, required, default IBKR), Stock (ComboInput with the stocks of `options('stock')`, required, placeholder "AAPL"), Amount + Currency, Description |
| Bulk           | Date, Broker (IBKR), Stock (empty), Original Currency, Description                                                                                                                                          |
| Import         | Required: common, Broker, Stock. Optional: Description. Broker and stock ignore case.                                                                                                                       |
| Search adds    | Stock                                                                                                                                                                                                       |
| Service fields | `broker: CatalogCodeField('broker', brokers.codes())`, `stock: TickerField('stock')`; `optionColumns = ['stock', 'broker']`                                                                                 |
| `duplicateKey` | date, broker, stock, original_amount, original_currency, description                                                                                                                                        |

### Taxes

| Property       | Value                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Record name    | Tax                                                                                                                                                                      |
| Total          | "Total taxes"                                                                                                                                                            |
| Columns        | Date, Amount, Currency, Country (code, `text`), Type (label, `text`), Description                                                                                        |
| Filters        | Months, Countries (multi-select of `options('country')`, each code with its name), Type (toggle group, multiple), Original Currency                                      |
| Fields         | Date, Amount + Currency, Country (SearchSelect of countries: "No country", then the used ones, then the others; default none), Type (Select, default Other), Description |
| Bulk           | Date, Original Currency, Country (none), Type (Other), Description                                                                                                       |
| Import         | Required: common. Optional: Country (code, ignoring case; blank is none), Type (singular or plural, ignoring case; blank is Other), Description                          |
| Search adds    | Country                                                                                                                                                                  |
| Type labels    | Tax, Social, Medical, Military, Other                                                                                                                                    |
| Service fields | `country: CatalogCodeField('country', countries.codes()).nullable()`, `type: EnumField('type', taxTypes).default('other')`; `optionColumns = ['country']`                |
| `duplicateKey` | date, original_amount, original_currency, country, type, description                                                                                                     |

### Commissions

| Property       | Value                                                              |
| -------------- | ------------------------------------------------------------------ |
| Record name    | Commission                                                         |
| Total          | "Total commissions"                                                |
| Columns        | Date, Amount, Currency, Type (label, `text`), Description          |
| Filters        | Months, Type (toggle group, multiple), Original Currency           |
| Fields         | Date, Amount + Currency, Type (Select, default Other), Description |
| Bulk           | Date, Original Currency, Type (Other), Description                 |
| Import         | Required: common. Optional: Type (as for taxes), Description       |
| Type labels    | ATM, Investment, Banking, Other                                    |
| Service fields | `type: EnumField('type', commissionTypes).default('other')`        |
| `duplicateKey` | date, original_amount, original_currency, type, description        |

### Balances

| Property       | Value                                                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Record name    | Balance                                                                                                                                                                |
| Total          | "Total balance", noun "balance": the [Balances summary](#balances-summary); scope line "3 balances"                                                                    |
| Columns        | Date, Name (`text`), Amount, Currency, Cash (`flag`), Description                                                                                                      |
| Filters        | Months, Names (multi-select of `options('name')`), Cash (`All / Yes / No`), Original Currency                                                                          |
| Fields         | Date, Name (ComboInput with the names of `options('name')`, required, up to 100, placeholder "Enter balance name..."), Amount + Currency, Cash (Checkbox), Description |
| Bulk           | Date, Name (empty), Original Currency, Cash, Description                                                                                                               |
| Import         | Required: common, Name. Optional: Cash (yes/no as for expenses), Description                                                                                           |
| Search adds    | Name                                                                                                                                                                   |
| Service fields | `name: StringField('name', 100)`, `cash: BooleanField('cash').default(false)`; `optionColumns = ['name']`; overrides `summary`                                         |
| `duplicateKey` | date, name, original_amount, original_currency, cash, description                                                                                                      |

A catalog field (Broker, Country) lists the codes its page's records use first, then every other code, each group A→Z by code ([`catalogOptions`](#renderer-shared-parts-srcpagesdatarecordstsx-srcpagesdataoptionsts)); its used codes are reloaded after writes, like Original Currency.

`batchFields` of every page are its Bulk fields. Export columns are the table columns in table order, with the converted and original amount columns as for expenses.

## Module shape

```
electron/
  db/schema/
    enums.ts                    # taxTypes, commissionTypes; transactionTypes removed
    categories.ts               # no type
    catalogs.ts                 # countries, brokers
    incomeCategories.ts
    incomes.ts dividends.ts taxes.ts commissions.ts balances.ts
  db/migrations/0009_*.sql      # every table, catalog rows, Unknown income category, categories.type dropped
  db/seed/categories.csv        # no type column
  services/
    core/converted.ts           # convertibleFields, descriptionField, duplicateKey write, options, summary, ListSummary.count
    core/fields.ts              # CatalogCodeField, TickerField
    core/categories.ts          # CategoryServiceBase
    catalogs.ts                 # CatalogService
    categories.ts               # CategoryService on CategoryServiceBase, no type
    income-categories.ts        # IncomeCategoryService
    expenses.ts                 # on the shared parts
    incomes.ts dividends.ts taxes.ts commissions.ts balances.ts
    services.ts                 # every new service built and wired
  ipc/contract.ts
src/
  App.tsx                       # one route per page
  layout/menu.ts                # data/income-categories
  components/data/TotalBlock.tsx  # noun
  pages/data/records.tsx        # recordPage, Months, dateRange, todayDate
  pages/data/options.ts         # catalogOptions, enumOptions, yesNoAll
  pages/data/DataPage.tsx       # summary.count, total.noun
  pages/ExpensesPage.tsx        # on recordPage
  pages/CategoriesPage.tsx      # no Type
  pages/IncomeCategoriesPage.tsx
  pages/IncomesPage.tsx DividendsPage.tsx TaxesPage.tsx CommissionsPage.tsx BalancesPage.tsx
  gallery/                      # TotalBlock with a noun
```

New domains: `catalogs`, `income-categories`, `incomes`, `dividends`, `taxes`, `commissions`, `balances`. No new folders.

## Boundaries

- [electron/README.md](../../electron/README.md): each table is a `convertibleTable` with its converted table and view, its service extends `ConvertedService`, and it joins the year list and the rate sync in `createServices`. Catalogs are fixed catalogs: rows in the migration, never seed data. Joins stay in views; the balances summary folds exported rows in the service and writes no SQL. Text the user types (stock is not, it is a code) sorts alphanumerically: balance names and descriptions are `StringField`s.
- [src/README.md](../../src/README.md): `pages/data/records.tsx` knows the app and calls `window.api`; `pages/data/options.ts` holds pure helpers; `components/` gets the `noun` of `TotalBlock` and `ComboInput` (a text field with suggestions), both added to the gallery in the same commit.
- New rule: a record page is built only from `recordPage` and the parts above. A behavior two record pages need is added to the shared parts first, never written in a page.
- New rule: every record page and catalog table is created by the one migration of this design; a page commit never adds a migration.
- user-interface.md:
  - 3.3: EARNINGS gets Categories (`Tag`) after Incomes, titled "Income Categories".
  - 4.1 Total: "The scope line counts matching records, or what the page card names (Balances: balances)."
  - 5.2: Type removed.
  - 5.5-5.10: the cards of Incomes, Income Categories, Balances, Dividends, Taxes, Commissions, from the page specs.
  - 8: Release 8 with its items.
