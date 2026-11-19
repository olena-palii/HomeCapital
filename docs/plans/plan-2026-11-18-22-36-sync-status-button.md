# Plan: Sync indicator as a status button

Status: Approved (2026-11-18)

## Reference

[design-2026-11-18-22-36-sync-status-button.md](../design/design-2026-11-18-22-36-sync-status-button.md)

## Behaviors to test

Tracer through `App`, `tests/component/layout/App.test.tsx`:

1. the header shows a "Sync" button in the success colors with the tooltip lines "All exchange rates are up to date." and "Click to open Currencies for details." (`StatusButton`, `SyncIndicator`).

`StatusButton`, `tests/component/base/StatusButton.test.tsx`:

2. it is found by its label, and clicking it calls onClick.
3. hovering it shows each tooltip line on a line of its own.
4. each kind has its background, border, icon, and text colors: success, warning, error, neutral.
5. spinning turns the icon; without it the icon stands still.
6. it is 36px high with a 16px icon.

`useLoadingIndicator`, `tests/component/base/useLoadingIndicator.test.tsx`:

7. with showAfter 0 it is true in the first render, and stays at least 400 ms after loading ends.

Sync state, `tests/unit/renderer/sync-state.test.ts`:

8. `syncState` takes missing before outdated, else synced, whether or not a sync runs.

Indicator through `App`:

9. Not up to date and Missing rates show the warning and error colors with their tooltip lines.
10. while a sync runs the icon turns, the color stays that of the state, and the tooltip starts with "Syncing exchange rates...".
11. a sync that ends stops the icon and drops the "Syncing exchange rates..." line.
12. until the status loads, the indicator is neutral and turning, with "Checking exchange rates..." and "Click to open Currencies for details.".
13. a failed first load leaves the indicator Checking.
14. clicking "Sync" on the Reports tab opens Data → Currencies and switches the menu to Data (the existing test, by the new name).

`IconButton`:

15. the tone and busy tests are removed with the props; the remaining tests stay green.

Gallery, `tests/component/gallery.test.tsx`:

16. the Base sections come in the order Buttons, Dialogs, Dropdowns, ..., Sync, Message boxes.
17. the Sync section shows the status button in all 7 states: neutral turning, and success, warning, error each idle and turning.

## Out of scope

- The round currency status icons and the Sync rates button: they come with the Currencies page.
