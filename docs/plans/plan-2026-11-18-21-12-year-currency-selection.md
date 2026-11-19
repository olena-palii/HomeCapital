# Plan: Year and currency selection

Status: Approved (2026-11-18)

## Reference

[design-2026-11-18-21-12-year-currency-selection.md](../design/design-2026-11-18-21-12-year-currency-selection.md)

## Behaviors to test

Backend, `tests/unit/years/years.list.test.ts`:

1. returns the current year from January 1 to today when there are no records.

Tracer through `App`, `tests/component/layout/App.test.tsx`:

2. after start the header shows the latest year in Year and the first default currency in Currency (`useSelection`, `Select` `label`).

Year rules, `tests/unit/renderer/years.test.ts`:

3. keeps the selection when the page type stays the same.
4. Data → Report turns All into the latest year and keeps a year.
5. Data or Report → Comparison compares the previous year with the selected one, All counting as the latest.
6. → Comparison with no earlier year compares the selected year with the next one.
7. → Comparison with one year compares that year with itself.
8. Comparison → Data or Report selects the later compared year.
9. `refreshYearSelection` keeps All and a year still in the list, and turns a year no longer in the list into the latest.

Year control through `App`:

10. on a data page Year lists All, then the years newest first.
11. on a report page Year lists the years only, and opening it from a data page with All selects the latest year.
12. on a comparison page Year A vs Year B show the previous and the selected year; back on a data page the later one is selected.

Base components, `tests/component/base/`:

13. `Select`: a disabled option shows its hint in a tooltip on hover and cannot be chosen.
14. `IconButton`: `tone` colors the icon with its role, `secondary` by default.
15. `IconButton`: `busy` shows a spinner instead of the icon.
16. `useLoadingIndicator`: false for the first 300 ms of loading, true after.
17. `useLoadingIndicator`: once shown it stays at least 400 ms after loading ends, and is never shown for a load under 300 ms.

Currency through `App`:

18. a default currency without rates is disabled with the hint "Exchange rates for {CODE} are not downloaded yet.", and the first enabled currency is selected.
19. with no enabled currency the first default currency is selected.
20. choosing another currency shows it in Currency.

Sync indicator, `tests/unit/renderer/sync-state.test.ts` and through `App`:

21. `syncState` takes the first state that applies: syncing, missing, outdated, synced.
22. the indicator shows the icon and tooltip of the state.
23. a sync-changed event reloads the indicator and the currencies: a currency that got rates becomes enabled.
24. clicking the indicator on the Reports tab opens Data → Currencies and switches the menu to Data.

Startup through `App`:

25. until the data loads, Year and Currency are disabled without a value and the indicator is not shown.
26. a load that lasts longer than 300 ms shows a spinner in the working area.
27. a failed load shows "Could not load the app data" with the error message.

Gallery, `tests/component/gallery.test.tsx`:

28. the Base tab shows the icon button tones and busy, and a dropdown with a disabled option that has a hint.

## Out of scope

- Reloading the year list after records change (`refreshYearSelection` is in) and the currencies after changes on the Currencies and Rates pages: they come with the first data page and with those pages (Release 3 on).
- Passing the year and currency to pages: pages are placeholders.
- The Settings button.
- e2e tests.
