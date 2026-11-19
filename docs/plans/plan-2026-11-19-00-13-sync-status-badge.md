# Plan: Sync indicator as a status badge

Status: Approved (2026-11-19)

## Reference

[design-2026-11-19-00-13-sync-status-badge.md](../design/design-2026-11-19-00-13-sync-status-badge.md)

## Behaviors to test

Tracer through `App`, `tests/component/layout/App.test.tsx`:

1. the header shows a "Synced rates" badge in the success colors with the tooltip lines "All exchange rates are up to date." and "Click to open Currencies for details." (`StatusBadge`, `SyncBadge`, `SyncIndicator`).

`StatusBadge`, `tests/component/base/StatusBadge.test.tsx` (replaces `StatusButton.test.tsx`):

2. with onClick it is a button found by its label, and clicking it calls onClick.
3. without onClick it is not a button and shows its label.
4. hovering it shows each tooltip line on a line of its own; without tooltip no tooltip shows.
5. each kind has its background, icon, and text colors and no border: success, warning, error, neutral.
6. a clickable badge gets the hover background of its kind.
7. spinning turns the icon; without it the icon stands still.
8. it is 28px high and fully rounded, with a 14px icon, and as wide as its label.

`SyncBadge`, `tests/component/data/SyncBadge.test.tsx`:

9. each state shows its kind, icon, and label: Checking... (turning), Synced rates, Outdated rates, Missing rates.
10. syncing shows a turning RefreshCw and "Syncing..." in the color of the state.
11. passes tooltip and onClick through: clickable with them, not a button without.

Indicator through `App`:

12. Not up to date and Missing rates show "Outdated rates" and "Missing rates" in the warning and error colors with their tooltip lines.
13. while a sync runs the badge shows "Syncing..." with a turning icon, the color stays that of the state, and the tooltip starts with "Syncing exchange rates...".
14. a sync that ends shows the label, icon, and tooltip of the state again.
15. until the status loads, the badge shows "Checking...", neutral and turning, with "Checking exchange rates..." and "Click to open Currencies for details.".
16. a failed first load leaves the badge on "Checking...".
17. clicking the badge on the Reports tab opens Data → Currencies and switches the menu to Data.
18. the Year and Currency dropdowns keep their place in every state of the badge: Checking..., Synced rates, Outdated rates, Missing rates, Syncing...

Gallery, `tests/component/gallery.test.tsx`:

19. the Base sections come in the order Buttons, Dialogs, ..., Status badges, Message boxes.
20. the Status badges section shows each kind still and turning, as a badge and as a button.
21. the Data tab shows the Sync badge section with Checking..., Synced rates, Outdated rates, Missing rates, and Syncing...; the Reports tab still shows that it has no components yet.

## Out of scope

- The Currencies page and its Status column with `SyncBadge`, and the tooltips of a currency status.
- Renaming the Not up to date status.
