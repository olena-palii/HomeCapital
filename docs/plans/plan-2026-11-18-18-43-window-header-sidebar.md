# Plan: Window, header, and sidebar

Status: Approved (2026-11-18)

## Reference

[design-2026-11-18-18-43-window-header-sidebar.md](../design/design-2026-11-18-18-43-window-header-sidebar.md)

## Before the behaviors: move files

No behavior changes; the existing tests stay green after each move.

- `src/lib/display-formats.ts` → `src/format/configs.ts` (`displayFormats` → `formatConfigs`); `src/lib/format.ts` and `src/lib/texts.ts` → `src/format/formatters.ts`; `tests/unit/renderer/format.test.ts` and `texts.test.ts` → `formatters.test.ts`.
- `src/lib/chart-colors.ts` → `src/styles/chart-colors.ts`; `src/components/base/styles.ts` → `src/styles/classes.ts` (`classes`, `focusRing`) and `src/styles/popups.ts` (`popupSpacing`).
- `src/index.css` → `src/styles/index.css`, with the font paths and the imports in `main.tsx`, `gallery/main.tsx`, and `tests/component/setup.ts` updated.
- `src/components/base/useTruncated.ts` → `useIsTextCut.ts` (`useIsTextCut`).
- `src/README.md` rewritten for the new structure and rules.

## Behaviors to test

Base components, `tests/component/base/`:

1. `Tabs`: the tab list is named by its label and shows a tab per entry, the active one selected, and the content of the active tab (tracer: Radix Tabs in `base`, no console warning).
2. `Tabs`: clicking another tab calls onChange with its value.
3. `Tabs`: the Right arrow on the focused tab selects the next tab.
4. `IconButton`: the button is found by its label, and clicking it calls onClick.
5. `IconButton`: hovering it shows its label in a tooltip.
6. `IconButton`: it is a 36px square.

The frame, `tests/component/layout/App.test.tsx`, through `App`:

7. the app opens on Data → Expenses: the Data tab is selected, the Expenses item is the current page, and the working area shows the title "Expenses" with "This view is not yet implemented".
8. the header shows "Grand Capital" and the sidebar toggle "Hide menu".
9. clicking a menu item opens its page and marks it as the current one.
10. switching to the Reports tab shows the REPORTS and COMPARISON sections and keeps the open page.
11. COMPARISON → Expenses opens "Expenses Comparison", and REPORTS → Expenses opens "Expenses Report".
12. Hide menu removes the sidebar and the working area takes the full width; Show menu brings it back.
13. after the sidebar is hidden and shown again, it is on the tab that was last open.
14. opening another page scrolls the working area back to the top.
15. the header is 56px high and the sidebar 224px wide.

Gallery, `tests/component/gallery.test.tsx`:

16. the gallery has the tabs Base, Data, and Reports; Base shows every section, and Data and Reports show "No components yet".

Window, `tests/e2e/app.spec.ts`:

17. the window opens at 1280 × 800, or at the size of the screen's work area when that is smaller.

## Out of scope

- Year filter, currency selector, sync indicator, and Settings in the header (item 5 and later).
- Real pages; every page shows the placeholder.
- Minimum window size and remembering the window size or position.
- Opening a page from outside the menu (for example the sync indicator) and the tab it switches to (item 5).
- Components of `components/data` and `components/reports`.
