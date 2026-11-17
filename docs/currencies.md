# Currencies

## Purpose

Provide a fixed catalog of world currencies and let the user pick a small
subset as their defaults, ordered by personal preference. Future features
(balances, reports, conversions) will draw from this catalog.

## Capabilities

- [Browse the catalog](#browse-the-catalog) — sort, filter, search, paginate
- [Mark a currency as default](#mark-a-currency-as-default) — promote one currency to the defaults
- [Remove a currency from defaults](#remove-a-currency-from-defaults) — demote a default back to a regular catalog entry
- [Reorder defaults](#reorder-defaults) — move a default one position up or down

## Global rules

- [ ] The catalog is read-only: users cannot add, edit, rename, or delete
      currency entries.
- [ ] The catalog comes pre-populated with roughly 155 currencies drawn
      from the active ISO 4217 list.
- [ ] Every currency has a 3-letter uppercase code (e.g. `USD`), a name
      (e.g. `US Dollar`), and a symbol (e.g. `$`); when a currency has no
      well-known symbol, the code is used as the symbol.
- [ ] Four currencies start as defaults in this order: `EUR`, `USD`,
      `UAH`, `CZK`.
- [ ] Defaults are always shown before non-defaults; defaults are ordered
      by the user's chosen position, non-defaults are ordered by code
      ascending.

## Shared concept: defaults

A currency is either a **default** (a favourite the user pinned for quick
access, with a position in an ordered list) or a regular catalog entry.
The four mark/remove/reorder capabilities below operate on this default
status and ordering; the catalog itself never changes.

The defaults form a dense ordered list: positions run `1..N` with no
gaps. Promoting a currency appends it at the end; removing one closes
the gap by shifting every later default up by one.

---

### Browse the catalog

**Purpose.** Let the user find and review currencies through sort,
filter, search, and pagination.

**Workflow.**

1. User browses the currency list, with defaults pinned at the top in the
   user's chosen order and non-defaults below in alphabetical order.
2. User filters the list to show only their defaults, or only the
   non-defaults.
3. User searches for `eur` and the Euro appears.
4. User pages through the results.

**Rules.**

- [ ] Listing returns currencies with defaults first (ordered by their
      position) and non-defaults after (ordered by code ascending), by
      default.
- [ ] When the user picks a sort column, results are ordered by that column
      first, with the default chain (defaults first by position, then code
      ascending) applied as tie-breakers.
- [ ] Sorting by a column the list does not have is an error that names the
      column and lists the sortable columns.
- [ ] Filter by default status accepts `yes` (defaults only), `no`
      (non-defaults only), or `all` (everything); `all` and an omitted
      filter behave the same.
- [ ] Search is a partial, case-insensitive match on code, name, or
      symbol; a match in any of the three brings the currency into the
      results.
- [ ] Special characters in the search term (e.g. `%`, `_`) are matched
      literally and are not interpreted as wildcards.
- [ ] Search and the default-status filter compose: searching while
      filtering by `yes` returns only defaults whose code, name, or symbol
      matches the search term.
- [ ] When the search matches both defaults and non-defaults, defaults
      stay pinned above the non-defaults in the results.
- [ ] Pagination uses `page` (1-based) and `size`; the response includes
      the total number of matching currencies and the total number of
      pages.
- [ ] `size` defaults to 20 when not specified.
- [ ] Listing succeeds with zero results when no currency matches the
      current filter and search; total count and total pages are reported
      as zero, with no error.

---

### Mark a currency as default

**Purpose.** Let the user promote a currency to their defaults list.

**Workflow.**

1. User picks a non-default currency (e.g. `GBP`) and marks it as
   default.
2. The currency joins the defaults at the bottom of the list.

**Rules.**

- [ ] Marking a non-default currency adds it to the defaults list at the
      end (its position becomes one greater than the highest current
      default position).
- [ ] Marking a currency that is already a default succeeds with no
      change to its position or to any other default.
- [ ] Marking an unknown currency fails with a clear error.

---

### Remove a currency from defaults

**Purpose.** Let the user demote a default back to a regular catalog
entry.

**Workflow.**

1. User picks one of their defaults (e.g. `CZK`) and removes it from
   defaults.
2. The currency drops back into the alphabetical non-default section;
   any defaults that were below it shift up by one position to keep the
   list dense.

**Rules.**

- [ ] Removing a default clears its position and demotes it to a regular
      catalog entry.
- [ ] Defaults positioned below the removed one each shift up by one so
      positions remain dense (`1..N-1`).
- [ ] Removing a currency that is not a default succeeds with no change.
- [ ] Removing an unknown currency fails with a clear error.
- [ ] The last remaining default cannot be removed; the error says that
      at least one currency must stay default.

---

### Reorder defaults

**Purpose.** Let the user adjust the order of their defaults one step at
a time.

**Workflow.**

1. User picks one of their defaults and moves it up one position; it
   swaps with the default immediately above.
2. _Alternatively:_ user moves it down one position and it swaps with
   the default immediately below.

**Rules.**

- [ ] Moving a default up swaps its position with the default
      immediately above it.
- [ ] Moving a default down swaps its position with the default
      immediately below it.
- [ ] Moving the top default up succeeds with no change; moving the
      bottom default down succeeds with no change.
- [ ] Moving a non-default currency in either direction succeeds with no
      change.
- [ ] Moving an unknown currency fails with a clear error.
