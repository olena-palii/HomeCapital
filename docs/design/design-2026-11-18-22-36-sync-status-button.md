# Design: Sync indicator as a status button

Status: Approved (2026-11-18)

## Problem

The header sync indicator is a bare icon that swaps to a spinner, unlike the sync indicators users know. [user-interface.md](user-interface.md) now describes it as a status button: "Sync" with a turning `RefreshCw` on a tag in the state color, and a neutral Checking state until the status is known ([2](user-interface.md#2-components) Status button and Loading indicator, [3.2 Sync Indicator](user-interface.md#sync-indicator)).

## Public interface

### Base components (`src/components/base/`)

`StatusButton`, exported from `index.ts`:

```tsx
export type StatusKind = MessageKind | 'neutral'; // success | warning | error | neutral

export type StatusButtonProps = {
  kind: StatusKind;
  icon: LucideIcon;
  /** The visible text, also the accessible name. */
  label: string;
  /** Lines of the tooltip, shown one under another. */
  tooltip: readonly string[];
  /** Turns the icon, for a process that runs. */
  spinning?: boolean;
  onClick: () => void;
};

<StatusButton kind="warning" icon={RefreshCw} label="Sync" tooltip={lines} spinning onClick={open} />;
```

- Look ([2](user-interface.md#2-components) Status button): 36px high, Medium radius, 12px side padding, a 16px icon, 8px gap, Label-style text; focus ring.
- Colors per kind: success, warning, and error use the message box roles (`*-bg` and `*-border`, icon `*`, text `*-text`, hover `bg-*-border`). Neutral uses `bg-border` and `border-border-strong`, `text-text-secondary` for both, and hover `bg-border-strong`.
- `spinning` adds `animate-spin` to the icon.

`IconButton` loses `tone` and `busy` and their `IconTone` type: nothing uses them.

`useLoadingIndicator(loading: boolean, options?: { showAfter?: number }): boolean`:

- `showAfter` defaults to 300 ms.
- With `0` it is true in the first render while `loading` is true, with no frame in between.
- The 400 ms minimum applies either way.

### Layout

`sync-state.ts`: `syncState(status)` returns `'missing' | 'outdated' | 'synced'` (missing before outdated); syncing is no longer a state.

`SyncIndicator({ status, onOpen })`, `status: SyncStatus | undefined`:

```tsx
const checking = useLoadingIndicator(status === undefined, { showAfter: 0 });
const turning = useLoadingIndicator(status?.syncing === true, { showAfter: 0 });
```

| Case       | Kind             | Icon                  | Spinning | Tooltip lines                                                         |
| ---------- | ---------------- | --------------------- | -------- | --------------------------------------------------------------------- |
| `checking` | neutral          | `RefreshCw`           | yes      | "Checking exchange rates...", "Click to open Currencies for details." |
| `turning`  | from `syncState` | `RefreshCw`           | yes      | "Syncing exchange rates...", "Click to open Currencies for details."  |
| otherwise  | from `syncState` | the icon of the state | no       | the line of the state, "Click to open Currencies for details."        |

- Kind from `syncState`: missing → error, outdated → warning, synced → success.
- Icons and lines of the states:
  - missing: `CircleAlert`, "Some amounts cannot be converted."
  - outdated: `TriangleAlert`, "Some rates are not up to date."
  - synced: `CircleCheckBig`, "All exchange rates are up to date."
- Label "Sync"; a click calls `onOpen`.

`Header` always renders `SyncIndicator` with `selection.sync`, which is `undefined` before the first load. After a failed first load it stays `undefined`, so the indicator stays Checking.

### Gallery

The Base tab:

- **Dialogs** moves right after Buttons.
- **Sync**, a new section before Message boxes, shows the app's own `SyncIndicator` in all 7 states (Checking, then synced, outdated, and missing each still and syncing), so its icons and tooltips are those of the app. The buttons stand on the page background.
- The `IconButton` tones and busy examples are removed.

## Data model

No changes.

## Module shape

```
src/
  components/base/
    StatusButton.tsx         # new, exported from index.ts
    IconButton.tsx           # tone and busy removed
    useLoadingIndicator.ts   # showAfter option
  layout/
    sync-state.ts            # no syncing state
    SyncIndicator.tsx        # StatusButton, Checking, turning, tooltip lines
    Header.tsx               # indicator always shown
  gallery/Gallery.tsx        # Dialogs after Buttons, Sync section with SyncIndicator
```

Tests:

- `tests/component/base/StatusButton.test.tsx`: new.
- `IconButton.test.tsx`: the tone and busy tests are removed.
- `useLoadingIndicator.test.tsx`, `tests/unit/renderer/sync-state.test.ts`, `tests/component/layout/App.test.tsx`, `tests/component/gallery.test.tsx`: updated.

## Boundaries

- [src/README.md](../../src/README.md):
  - `StatusButton` knows nothing about syncing, and its colors are role classes chosen by `kind`.
  - `SyncIndicator` in `layout/` maps the sync status to kind, spinning, and tooltip.
- No rule changes.
