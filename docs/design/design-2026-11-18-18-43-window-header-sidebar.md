# Design: Window, header, and sidebar

Status: Approved (2026-11-18)

## Problem

The app shows only its name. Every later page needs the frame of [user-interface.md 3.1–3.3](user-interface.md#31-application-window): the window with a header, a sidebar with the Data and Reports menus, and a working area that shows the open page. Until a page is built, its menu item opens a placeholder. The renderer folders are also regrouped, so that page parts (`components/data`, `components/reports`) and app parts (`layout`, `pages`) have their own place before they are written.

## Public interface

### Base components (`src/components/base/`, exported from `index.ts`)

`Tabs({ label, value, onChange, tabs, children })`:

```tsx
<Tabs
  label="Menu"
  value={tab}
  onChange={setTab}
  tabs={[
    { value: 'data', label: 'Data', icon: Database },
    { value: 'reports', label: 'Reports', icon: ChartColumn },
  ]}
>
  {/* content of the active tab */}
</Tabs>
```

- Radix `Tabs`: a `tablist` named by `label`, one `tab` per entry, and one `tabpanel` with `children` for the active tab.
- Click or Left / Right arrow selects a tab and calls `onChange`; Tab moves from the active tab into the panel.
- Look ([2](user-interface.md#2-components), [3.3](user-interface.md#33-sidebar)): tabs share the row equally; 16px icon and Label-style name, 12px vertical padding; the active tab is `heading` with a 2px `primary` underline, the others `text-muted`; square corners.

`IconButton({ icon, label, ...buttonProps })`:

```tsx
<IconButton icon={Menu} label={sidebarOpen ? 'Hide menu' : 'Show menu'} onClick={toggleSidebar} />
```

- A 36px square with Medium radius and a 20px `text-secondary` icon; `border` background on hover; focus ring.
- `label` is the accessible name and the text of a `Tooltip` shown on hover.

`useTruncated` is renamed `useIsTextCut` (file `useIsTextCut.ts`); it stays internal to `base`.

### Layout (`src/layout/`)

`menu.ts`, the menu of [3.3](user-interface.md#33-sidebar) as data:

```ts
export type MenuTab = 'data' | 'reports';
export type PageId = 'data/expenses' | 'data/categories' | ... | 'reports/expenses' | ... | 'comparison/capital';
export type MenuItem = { id: PageId; label: string; title: string; icon: LucideIcon };
export type MenuSection = { title: string; items: MenuItem[] };

export const menu: Record<MenuTab, MenuSection[]>;
export const startPage: PageId; // 'data/expenses'
export function findMenuItem(id: PageId): MenuItem;
```

- `label` is the name in the menu; `title` is the page title ([3.1 Page titles](user-interface.md#31-application-window)): equal to `label` on the Data tab, "{label} Report" in REPORTS, "{label} Comparison" in COMPARISON.
- Section titles are written in normal case ("Expenses", "Comparison"); the Overline style makes them uppercase.

`App` (`src/App.tsx`) holds the state of the frame and passes it down:

```tsx
const [page, setPage] = useState<PageId>(startPage);
const [tab, setTab] = useState<MenuTab>('data');
const [sidebarOpen, setSidebarOpen] = useState(true);
```

| Component                                     | Behavior                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Header({ sidebarOpen, onToggleSidebar })`    | 56px `surface-subtle` strip with a `border` bottom line: `IconButton` ☰ ("Hide menu" / "Show menu") and "Grand Capital" in Heading with `tracking-tight`. Nothing on the right yet.                                                                                                                                                                             |
| `Sidebar({ tab, onTabChange, page, onOpen })` | 224px `surface-muted` column with a `border` right line: `Tabs` Data / Reports, then the sections of `menu[tab]`. Each section is a `<section>` named by its Overline title; each item is a button with a 16px icon. The open page's item has `aria-current="page"`, `primary` background and `on-primary` text; other items get a `border` background on hover. |
| `WorkingArea({ page, children })`             | The `surface` area that fills the rest and scrolls on its own; scrolls back to the top when `page` changes.                                                                                                                                                                                                                                                      |
| `Placeholder({ title })`                      | Centered both ways: the title as `h1` in Title style, `text`, and "This view is not yet implemented" in `text-muted`.                                                                                                                                                                                                                                            |

- The sidebar is not rendered while hidden; the working area then takes the full width. `tab` lives in `App`, so the sidebar comes back on the last tab. No animation.
- Switching tabs changes only the menu; the open page stays, and no item is highlighted when the open page is on the other tab.
- Every page shows `Placeholder` with its `title` for now; the pages of later releases replace it.

### Window (`electron/main.ts`)

`BrowserWindow` opens at 1280 × 800, each side capped by `screen.getPrimaryDisplay().workAreaSize`, centered (Electron's default without `x` / `y`), with no minimum size and no remembered bounds.

### Gallery

`Gallery` gets `Tabs` Base / Data / Reports. Base holds the current sections plus a "Tabs and icon buttons" section; Data and Reports show an `EmptyState` "No components yet" until their components arrive.

## Data model

No changes.

## Module shape

New and moved files:

```
src/
  App.tsx                     # the frame state; Header, Sidebar, WorkingArea
  components/base/
    Tabs.tsx, IconButton.tsx  # new
    useIsTextCut.ts           # was useTruncated.ts
  layout/                     # new: Header.tsx, Sidebar.tsx, WorkingArea.tsx, Placeholder.tsx, menu.ts
  format/                     # was lib/
    configs.ts                # formatConfigs (was lib/display-formats.ts, displayFormats)
    formatters.ts             # formatNumber, formatAmount, formatPercent, formatDate, countOf (was lib/format.ts, lib/texts.ts)
  styles/                     # new
    index.css                 # was src/index.css; font paths updated
    classes.ts                # classes, focusRing (was components/base/styles.ts)
    popups.ts                 # popupSpacing (was components/base/styles.ts)
    chart-colors.ts           # was lib/chart-colors.ts, unchanged
```

`src/lib/` and `components/base/styles.ts` are removed. `main.tsx`, `gallery/main.tsx`, and `tests/component/setup.ts` import `styles/index.css`. `components/data/`, `components/reports/`, and `pages/` are created by the items that add their first file.

Tests:

- `tests/component/base/Tabs.test.tsx`, `IconButton.test.tsx`.
- `tests/component/layout/App.test.tsx`: the frame through `App`; replaces `smoke.test.tsx`.
- `tests/component/gallery.test.tsx`: gallery tabs.
- `tests/unit/renderer/formatters.test.ts`: `format.test.ts` and `texts.test.ts` merged, imports updated.
- `tests/e2e/app.spec.ts`: window size.

No new dependency: `Tabs` is part of `radix-ui`, `screen` part of `electron`.

## Boundaries

[src/README.md](../../src/README.md) is rewritten for the new structure:

- `components/` knows nothing about the app: no `window.api`, no app state, only props; every component is in the gallery (tab Base, Data, or Reports). `components/base` holds the general controls of [user-interface.md 2](user-interface.md#2-components); `components/data` and `components/reports` are built from `base`. Radix UI is imported only in `components/base`.
- `layout/` and `pages/` know the app (menu, open page, later `window.api`, year, and currency) and take their controls from `components/`.
- `format/` is the only place that turns values into text; `styles/` holds everything about the look: `index.css` (Tailwind, fonts, color roles, text styles) and the style values that TypeScript needs (`classes`, `focusRing`, `popupSpacing`, chart colors).
- Existing rules stay: role colors and `font-*` styles only, `className` of a base component for layout only.

[electron/README.md](../../electron/README.md): no rule changes.

Docs: the behavior is in [user-interface.md](user-interface.md) 2 (Header icon button, Tabs) and 3.1–3.3; the roadmap item is checked.
