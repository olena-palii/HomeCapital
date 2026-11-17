# Design: Alphanumeric sort

Status: Approved (2026-11-15)

## Problem

Text the user types (expense descriptions, category names) sorts by SQLite's byte order: upper case before lower case, Ukrainian letters out of the alphabet's order (`і`, `ї`, `є`, `ґ` after `я`), and numbers by their digits (`10 кг` before `9 кг`). A sort column a list does not have is not reported: it breaks the SQL or is silently ignored.

## Public interface

### Alphanumeric order of text fields

Every `StringField` (today `expenses.description` and `categories.name`) sorts in alphanumeric order ignoring case, in `list` and `export`, as the chosen sort and inside the default sort: spaces and punctuation, then numbers, then Latin letters, then Cyrillic letters. A run of digits sorts by its value (`9 кг`, `10 кг`, `100 кг`); leading zeros do not count, and the separators of a decimal number are punctuation, so `1.5` sorts before `1.10`. Each script sorts in the letter order of the Ukrainian collator (`Intl.Collator('uk')`). So Ukrainian text follows the Ukrainian alphabet, a Latin letter with a diacritic sits next to its base letter (`é` next to `e`), and other Cyrillic letters (`ё`, `ы`, `ў`, `ј`) sit where the collator places them, among the Cyrillic letters. The order is per letter: multi-letter rules of a language are not applied. Values equal but for case fall back to the rest of the sort. Other fields sort as stored, `date` included.

```ts
expenses.list({ sortBy: 'description', sortOrder: 'asc' }); // '9 кг', '10 кг', 'apple', 'Food', 'Zoo', 'Їжа', 'кава', 'Кава 2', 'Кава 10', 'Таксі', 'Яблуко'
categories.list(); // default sort, name A→Z: 'apple', 'Food', 'Zoo', 'Їжа', 'кава', 'Таксі', 'Яблуко'
```

### Sort by category

Sorting by category orders expenses by `category_id`, not by the category name. The `category` label is not a sort column; the interface sends `category_id` for the Category column.

```ts
expenses.list({ sortBy: 'category_id' }); // by category id
```

### Unknown sort column

`list` and `export` throw when `sortBy` is not a sortable column of the service. The message lists the sortable columns.

```ts
expenses.list({ sortBy: 'category' });
// Error: Cannot sort by "category". Sortable columns: id, created_at, updated_at, origin, date, original_amount,
// original_currency, category_id, mandatory, regular, description, currency, amount, rate_match
```

- The sortable columns of a service are the columns of its table. `ConvertedService` adds the converted columns (`currency`, `amount`, `rate_match`).
- Without a default currency, sorting by a converted column falls back to the default sort, in `list` and in `export`, as `list` already does.

## Repository (`electron/db`)

```ts
// repository.ts
/** `alphanumeric` sorts text in alphanumeric order ignoring case, Cyrillic included, numbers by value. */
export type SortSpec<T> = { column: keyof T; order: 'asc' | 'desc'; nulls?: 'first' | 'last'; alphanumeric?: boolean };
```

`Query.orderByClauses` sorts an `alphanumeric` spec by `sort_key(column)`. `openDb` (`connection.ts`) registers the SQL function `sort_key` next to the `lower` override. It replaces every Latin and Cyrillic letter with its rank, a private-use code point from `U+E100`; a rank table is built once, from the collator. Every run of digits becomes a mark of its length (`U+E000` plus the length) followed by the digits without leading zeros, so a shorter number sorts first and numbers of one length sort by their digits:

```ts
const collator = new Intl.Collator('uk', { sensitivity: 'base' });
const letters = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCharCode(from + i))
    .filter((c) => /\p{L}/u.test(c))
    .sort(collator.compare);
// Latin first, then Cyrillic, whatever script order the locale prefers.
const RANKS = new Map(
  [...letters(0x0041, 0x024f), ...letters(0x0400, 0x04ff)].map((c, i) => [c, String.fromCharCode(0xe100 + i)]),
);

const numberKey = (digits: string) => {
  const n = digits.replace(/^0+(?=\d)/, '');
  return String.fromCharCode(0xe000 + Math.min(n.length, 0xff)) + n;
};
const lettersKey = (text: string) => [...text].map((c) => RANKS.get(c) ?? c).join('');

sqlite.function('sort_key', { deterministic: true }, (s: string | null) =>
  s == null
    ? null
    : s
        .normalize('NFC')
        .toLowerCase()
        .split(/(\d+)/)
        .map((part, i) => (i % 2 === 1 ? numberKey(part) : lettersKey(part)))
        .join(''),
);
```

Spaces and punctuation keep their code points, below every length mark and rank, so they come first.

## Data model

No changes.

## Module shape

- `electron/db/connection.ts`: `sort_key`.
- `electron/db/repository.ts`, `electron/db/query.ts`: `alphanumeric` in `SortSpec`.
- `electron/services/core/service.ts`: `toRepoSort` marks the specs of `StringField` columns `alphanumeric`, in the chosen and the default sort; throws for a `sortBy` that is not sortable; the sortable columns are a parameter of `toRepoSort`, by default the table's columns.
- `electron/services/core/converted.ts`: passes the columns of `<table>_list` (the table's plus the converted ones) as the sortable columns; without a default currency, `export` falls back to the default sort for them like `list`.

No new domain.

## Boundaries

- [electron/README.md](../../electron/README.md): the service never touches SQL; it marks a sort spec `alphanumeric` from the field type, and the repository turns it into SQL. Fields only describe values: the service reads the field type, the field does nothing.
- New rule in `electron/README.md`: text the user types is a `StringField` and sorts alphanumerically, numbers by value; codes, enums, and dates use their own fields and sort as stored.
- Docs: [docs/expenses.md](../expenses.md) and [docs/categories.md](../categories.md): alphanumeric sort of the description and the name; [docs/expenses.md](../expenses.md): sort by category; the four data docs (expenses, categories, currencies, rates): an unknown sort column is an error that lists the sortable columns. [user-interface.md](user-interface.md) 5.1: sorting by Category orders expenses by category id, not by the category name; the roadmap item matches.
