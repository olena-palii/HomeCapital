# Design: Sync indicator as a status badge

Status: Approved (2026-11-19)

## Problem

The "Sync" status button in the header does not name the state it shows: only its color and the tooltip tell it. [user-interface.md](user-interface.md) now describes a compact status badge whose text names the state, shared by the header sync indicator and, later, the Status column of the Currencies page ([2](user-interface.md#2-components) Status badge, [3.2 Sync Indicator](user-interface.md#sync-indicator), [Sync Status of a Currency](user-interface.md#sync-status-of-a-currency)).

## Public interface

### Base components (`src/components/base/`)

`StatusBadge` replaces `StatusButton`, exported from `index.ts`; `StatusKind` stays:

```tsx
export type StatusKind = MessageKind | 'neutral'; // success | warning | error | neutral

export type StatusBadgeProps = {
  kind: StatusKind;
  icon: LucideIcon;
  /** The visible text; the accessible name of a clickable badge. */
  label: string;
  /** Lines of the tooltip, shown one under another; no tooltip without it. */
  tooltip?: readonly string[];
  /** Turns the icon, for a process that runs. */
  spinning?: boolean;
  /** Makes the badge a button. */
  onClick?: () => void;
  /** Layout only. */
  className?: string;
};

<StatusBadge kind="warning" icon={TriangleAlert} label="Outdated rates" tooltip={lines} onClick={open} />;
<StatusBadge kind="error" icon={CircleAlert} label="Missing rates" />;
```

- Look ([2](user-interface.md#2-components) Status badge): `h-7`, `rounded-full`, `px-2.5`, `gap-1.5`, a `size-3.5` icon, `font-caption font-medium`, no border; the width follows the label.
- Colors per kind, solid: success `bg-success`, error `bg-danger`, both with `text-on-primary`; warning `bg-warning-light` with `text-warning-text`; neutral `bg-border-strong` with `text-text`. The icon takes the text color.
- With `onClick` it is a `<button>` with `cursor-pointer`, the focus ring, and a darker hover background: `bg-success-text`, `bg-danger-strong`, `bg-warning-medium`, `bg-border-hover`. Without it, a `<span>`.
- `spinning` adds `animate-spin` to the icon.

### Data components (`src/components/data/`)

`SyncBadge`, a new folder with its first file, the one place that knows how each sync state looks:

```tsx
export type SyncBadgeState = 'checking' | 'synced' | 'outdated' | 'missing';

export type SyncBadgeProps = {
  state: SyncBadgeState;
  /** Rates are being downloaded: a turning RefreshCw and "Syncing...", in the color of the state. */
  syncing?: boolean;
  tooltip?: readonly string[];
  onClick?: () => void;
  /** Layout only. */
  className?: string;
};
```

| State      | Kind    | Icon                 | Label          |
| ---------- | ------- | -------------------- | -------------- |
| `checking` | neutral | `RefreshCw`, turning | Checking...    |
| `synced`   | success | `CircleCheckBig`     | Synced rates   |
| `outdated` | warning | `TriangleAlert`      | Outdated rates |
| `missing`  | error   | `CircleAlert`        | Missing rates  |

`syncing` replaces the icon with a turning `RefreshCw` and the label with "Syncing..."; the kind stays that of the state.

### Layout

`SyncIndicator({ status, onOpen })` keeps its props, `checking` and `turning`, and its tooltip lines. It renders:

```tsx
<span className="grid">
  {/* Invisible badges of every label keep room for the widest, so the dropdowns do not move. */}
  {reserved.map(({ state, syncing }) => (
    <SyncBadge key={...} state={state} syncing={syncing} className="invisible col-start-1 row-start-1" />
  ))}
  <SyncBadge state={...} syncing={turning} tooltip={[line, openLine]} onClick={onOpen}
    className="col-start-1 row-start-1 justify-self-start" />
</span>
```

- `reserved`: the four states, and one syncing badge.
- State: `checking` until the status is known, else `syncState(status)`.
- The tooltip lines stay as they are now.

`Header` is unchanged.

### Gallery

- Base tab: the **Sync** section becomes **Status badges**: each kind with an icon and a label, still and turning, as a span and as a button.
- Data tab: instead of "No components yet", a **Sync badge** section with the 5 looks: Checking..., Synced rates, Outdated rates, Missing rates, and Syncing...

## Data model

No changes.

## Module shape

```
src/
  components/base/
    StatusBadge.tsx          # new, replaces StatusButton.tsx; exported from index.ts
  components/data/
    SyncBadge.tsx            # new folder; the look of each sync state
  layout/
    SyncIndicator.tsx        # SyncBadge in a slot as wide as the widest state
  styles/index.css           # warning-light, warning-medium, border-hover
  gallery/Gallery.tsx        # Status badges in Base, Sync badge in Data
```

Tests:

- `tests/component/base/StatusBadge.test.tsx`: replaces `StatusButton.test.tsx`.
- `tests/component/data/SyncBadge.test.tsx`: new.
- `tests/component/layout/App.test.tsx`, `tests/component/gallery.test.tsx`: updated.

## Boundaries

- [src/README.md](../../src/README.md):
  - `StatusBadge` knows nothing about syncing; its colors are role classes chosen by `kind`.
  - `SyncBadge` in `components/data` takes only props and is built from `StatusBadge`; it does not import `layout/` or `window.api`.
  - `SyncIndicator` in `layout/` turns the app's sync status into the state, `syncing`, and the tooltip.
  - `className` of both badges is layout only: grid placement and `invisible`.
- No rule changes.
