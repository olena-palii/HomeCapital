Status: Approved (2026-05-03)

# Plan: Currencies

Status: Approved (2026-05-03)

## Reference

[design-2026-05-03-15-15-currencies.md](../design/design-2026-05-03-15-15-currencies.md)

## Behaviors to test

### Tracer bullet (schema + migration + service wired end-to-end)

1. `list returns the seeded currencies after migrations run`.

### Migration content

2. `migration produces approximately 155 currency rows`.
3. `all seeded codes are exactly 3 characters, uppercase, and unique`.
4. `exactly 4 seeded rows have default=true and a non-null priority; all others have default=false and null priority`.
5. `seeded defaults are EUR=1, USD=2, UAH=3, CZK=4 in that order`.
6. `EUR has name "Euro" and symbol "€"`.
7. `USD has name "US Dollar" and symbol "$"`.
8. `UAH has name "Ukrainian Hryvnia" and symbol "₴"`.
9. `CZK has name "Czech Koruna" and symbol "Kč"`.
10. `GBP, JPY, and CHF are present with expected names and symbols`.

### List ordering and search

11. `list orders defaults first by priority ascending, then non-defaults by code ascending`.
12. `list paginates with page and size, defaulting to size 20`.
13. `list reports total count and total pages alongside items`.
14. `list searches by code case-insensitively (partial match)`.
15. `list searches by name case-insensitively (partial match)`.
16. `list searches by symbol case-insensitively`.
17. `list keeps defaults pinned at top when search matches both default and non-default rows`.
18. `list returns empty result with zero counts when no row matches the search`.
19. `list filtered by default='yes' returns only default currencies, ordered by priority ascending`.
20. `list filtered by default='no' returns only non-default currencies, ordered by code ascending`.
21. `list filtered by default='all' or with the filter omitted returns every currency`.
22. `list combines default filter with search (e.g. default='yes' + search='u' returns matching defaults only)`.

### Favorite and unfavorite

23. `favorite sets default=true and priority = max(priority) + 1 on a non-default currency`.
24. `favorite sets default=true and priority = 1 when no defaults currently exist`.
25. `favorite returns ok with no change when currency is already default`.
26. `favorite returns errorNotFound issue when id does not exist`.
27. `unfavorite sets default=false and priority=null on a default currency`.
28. `unfavorite renumbers remaining defaults to stay dense 1..N-1`.
29. `unfavorite the last remaining default leaves zero defaults and no renumber to do`.
30. `unfavorite returns ok with no change when currency is not a default`.
31. `unfavorite returns errorNotFound issue when id does not exist`.

### Move up and move down

32. `moveUp swaps priority with the default neighbor above`.
33. `moveUp returns ok with no change when currency is already the top default`.
34. `moveUp returns ok with no change when currency is not a default`.
35. `moveUp returns errorNotFound issue when id does not exist`.
36. `moveDown swaps priority with the default neighbor below`.
37. `moveDown returns ok with no change when currency is already the bottom default`.
38. `moveDown returns ok with no change when currency is not a default`.
39. `moveDown returns errorNotFound issue when id does not exist`.

## Out of scope

- IPC handlers wiring CurrencyService to the renderer.
- UI: settings page, favorite/unfavorite buttons, move up/down buttons, search box.
- Balance entity that selects a currency.
- Transaction-currency vs balance-currency conversion logic.
- Exchange rate fetching, storage, or refresh policy.
- Adding `defaultPageSize` to the generic Service base (decided against during grilling — pagination defaults will be handled at the UI layer later).
- User-facing create, edit, rename, or delete of currencies (catalog is read-only).
- Last-remaining-default invariant at service level (UI disables the unfavorite button instead).
