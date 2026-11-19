# Design: Base components

Status: Approved (2026-11-17)

## Problem

Every page is built from the same controls of [user-interface.md 2](user-interface.md#2-components): buttons, dropdowns, checkboxes, toggles, tooltips, message boxes, empty states, and spinners. Without shared components each page would repeat their look and reimplement positioning, keyboard handling, and closing on Esc or an outside click.

## Public interface

All components are in `src/components/base/`, one file each, exported by name. Pages import only from there, never from Radix. A `className` prop, where present, goes on the outer element and is for layout only (margins, width), never colors or text styles.

### Buttons

```tsx
type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'danger';
<Button variant="primary" icon={Plus} onClick={onAdd}>Add</Button>
<Button variant="danger" icon={Trash2} disabled>Delete</Button>
<Button variant="secondary" icon={Upload} size="wide">Import CSV</Button>
<RowIconButton icon={SquarePen} label="Edit" onClick={() => edit(row)} />
```

- `Button`: native `<button type="button">` with every other `<button>` prop passed through; `icon` is a Lucide component drawn at 16px before the text.
- `RowIconButton`: 28px square, `label` is its accessible name and is required, since it has no text.
- `size`: `standard` (default, at least 100px) or `wide` (at least 128px, for Import CSV and Export CSV); text centered, a longer text makes the button wider.
- Disabled: `opacity-50`, no hover, no click.

### Select (single choice)

```tsx
type Option<V extends string> = { value: V; label: string; disabled?: boolean };
<Select<V> value={value} onChange={(v: V) => ...} options={options} placeholder="Currency" />
```

- Radix `Select` with `position="popper"`: the list opens below, or above when there is no room.
- Width: the trigger is as wide as its longest possible label (every option and the placeholder), so it does not change with the choice, and at most 240px; a longer label is cut with "..." and shown whole in a tooltip. The list is at least as wide as the trigger and at most 320px; longer option labels wrap. The candidate labels are drawn invisibly by CSS (`content: attr(data-label)`), so they are not part of the page text.
- The chosen option is bold; a disabled option is greyed out and cannot be picked.
- Arrow keys move the highlight, Enter picks, Esc closes without a change, an outside click closes.

### MultiSelect

```tsx
<MultiSelect<V> value={values} onChange={(vs: V[]) => ...} options={options} placeholder="Columns" allLabel="All columns" />
```

- Radix `DropdownMenu` with a `CheckboxItem` per option and **Select all** at the top; the menu stays open while ticking.
- Select all is checked when all options are, shows a dash when some are, and selects all or none.
- Width: as for `Select`, with the candidates placeholder, all label, every option label, and "{N} selected" for every possible N.
- Trigger label ([2.1](user-interface.md#21-multi-select-dropdown)): all selected → `allLabel`; none → `placeholder`; one → that option's label; several → `{N} selected`.
- `onChange` gets the values in option order.

### Checkbox

```tsx
<Checkbox checked={value} onChange={setValue} label="Mandatory" />
<Checkbox checked="indeterminate" onChange={...} label="Select all" />
```

Radix `Checkbox`; `checked` is `boolean | 'indeterminate'`; clicking the label toggles it.

### ToggleGroup

```tsx
<ToggleGroup type="single" value={v} onChange={(v: V) => ...} options={options} />
<ToggleGroup type="multiple" value={vs} onChange={(vs: V[]) => ...} options={options} />
```

Radix `ToggleGroup`. In `single` mode the selected button cannot be unselected by clicking it again, so there is always a value.

### Tooltip

```tsx
<Tooltip content="Full description text">
  <span>{short}</span>
</Tooltip>
```

Radix `Tooltip` with its own provider inside, 300 ms delay, above the element or below when there is no room. `disabled` keeps it closed, as dropdowns do while their label is not cut.

### MessageBox, EmptyState, Spinner

```tsx
type MessageKind = 'success' | 'warning' | 'error';
<MessageBox kind="error" title="Import failed">{text}</MessageBox>
<EmptyState text="No data found" />
<Spinner className="size-5" />
```

- `MessageBox`: colors and icon of [2.2](user-interface.md#22-message-boxes); `title` is optional; `role="alert"` for `error`, `role="status"` otherwise. Every kind has its border and icon, the title is optional, and the text has the same color with and without a title. An error without a title is the save error of the dialogs ([4.2](user-interface.md#42-add--edit-dialog)).
- `EmptyState`: `Inbox` icon above the text.
- `Spinner`: `role="status"` with the accessible name "Loading"; 16px unless `className` sizes it.

### Look not given in section 2

Added to [user-interface.md 2](user-interface.md#2-components):

| What               | Look                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Button size        | Label style, padding 8px × 12px, Medium radius, 16px icon, 8px icon → text                                                         |
| Button width       | At least 100px; at least 128px for wide buttons                                                                                    |
| Dropdown width     | Longest possible label, at most 240px; list at most 320px                                                                          |
| Disabled           | 50% opacity                                                                                                                        |
| Keyboard focus     | `text-muted` outline, 2px with a 2px offset, on every focusable control, only when focused by keyboard                             |
| Highlighted option | `surface-muted` background, in single- and multi-select dropdowns                                                                  |
| Tooltip delay      | 300 ms                                                                                                                             |
| Popup placement    | List 4px from the field, tooltip 8px from the element, at least 8px from the window edge; set once in `popupSpacing` (`styles.ts`) |
| Spinner            | 16px by default, 2px ring                                                                                                          |
| Message box        | Large radius, 16px padding, 20px icon on the left, title in Subheading, text in Body                                               |
| Empty state        | 24px `Inbox` icon, 8px above the text in Body                                                                                      |

## Data model

No changes.

## Module shape

- `src/components/base/`: `Button.tsx` (also `RowIconButton`), `Select.tsx`, `MultiSelect.tsx`, `Checkbox.tsx`, `ToggleGroup.tsx`, `Tooltip.tsx`, `MessageBox.tsx`, `EmptyState.tsx`, `Spinner.tsx`, and `index.ts` exporting them.
- `src/gallery/` with `gallery.html` and `vite.gallery.config.ts`: a page with every component in every state, opened in the browser by `npm run gallery` (Vite without Electron) and not part of the app build. A new component or state is added to it in the same commit; a component test renders it, so a broken gallery or a console error fails the tests.
- New dependency: `radix-ui`.
- Tests: `tests/component/base/`, one file per component.

## Boundaries

- [src/README.md](../../src/README.md): role colors and `font-*` styles only. New rule: pages build controls only from `src/components/base/`; Radix is imported only there.
- Docs: [user-interface.md](user-interface.md) section 2 gets the table above; section 7 lists Radix UI; the roadmap item is checked.
