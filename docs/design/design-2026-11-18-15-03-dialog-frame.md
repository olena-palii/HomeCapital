# Design: Dialog frame and keyboard

Status: Approved (2026-11-18)

## Problem

Add / Edit, Bulk Update, Confirm Deletion, Cannot Delete, Add to Default Currencies, and the CSV Import Wizard share one frame ([user-interface.md 2.3](user-interface.md#23-dialog-frame)) and one keyboard behavior ([2.4](user-interface.md#24-keyboard)). Without a shared component each dialog would repeat the layout and reimplement focus, Enter, Esc, and the protection against closing by a missed click.

## Public interface

The three components are in `src/components/base/Dialog.tsx` and exported from `index.ts`.

```tsx
{
  editing && (
    <Dialog title="Edit Expense" onClose={() => setEditing(null)} busy={saving}>
      <DialogBody>...fields...</DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={close} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={save} disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

{
  confirming && (
    <Dialog title="Confirm Deletion" onClose={close}>
      <DialogBody>...text...</DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button variant="danger" onClick={remove}>
          Delete
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
```

`Dialog({ title, onClose, busy?, children })`:

- Open while rendered: the page renders it only while the dialog is open, and `onClose` removes it. Nothing is kept between openings, so every opening starts from its initial values.
- Radix `Dialog` (modal) in a portal: `role="dialog"` named by the title, focus kept inside (Tab and Shift+Tab wrap around), the page behind does not scroll, and on close the focus returns to the element that opened it.
- Closes, through `onClose`, on **X** and on **Esc**; buttons such as Cancel call `onClose` themselves. Esc closes only the topmost layer: an open dropdown inside the dialog is a Radix layer above it and takes the first Esc. A click on the overlay does nothing.
- `busy`: X is disabled and Esc does nothing (while saving, [4.2](user-interface.md#42-add--edit-dialog)). The page disables its own buttons and fields.
- Focus on open: the first enabled form control in the content (text input, text area, dropdown, checkbox); without one, X.
- Enter: the body and the footer are inside a `<form>`, and the button that completes the input is a `Button type="submit"`. The browser's implicit submission does the rest: Enter in a single-line field clicks that button and so runs its `onClick`, and does nothing while it is disabled; Enter on a focused button presses that button; a dropdown and a text area keep their own Enter. The form's `submit` is cancelled, so the page never reloads. A dialog has at most one submit button; dialogs that only confirm or inform have none.

`DialogBody({ children })`: the content; the only part that scrolls when it is too long.

`DialogFooter({ children })`: the button row, right-aligned with 8px between buttons and a `border` line above. The buttons stand in the order they are written.

Look ([1.3](user-interface.md#13-shapes-and-spacing), [2.3](user-interface.md#23-dialog-frame)):

```
┌───────────────────────────── 512px ─┐
│ Edit Expense                      X │  title in Heading, text-faint X 20px
├─────────────────────────────────────┤
│ fields...                          ▲│  DialogBody: scrolls when too long
│                                    ▼│
├─────────────────────────────────────┤
│                    [Cancel] [Save]  │  DialogFooter: stays at the bottom
└─────────────────────────────────────┘
```

- `surface` window with Large radius over the `overlay`, centered; 512px wide, narrower when the window is, and at least 24px from every edge of the window.
- 24px horizontal and 16px vertical padding; the title row and the button row are separated from the content by a `border` line, with 16px on both sides of each line.
- When the content is too long, only `DialogBody` scrolls, so its scroll bar runs between the two lines; the title row and the button row stay in place.

Radix asks for a description of the dialog; the frame has none of its own, so it sets `aria-describedby={undefined}` and Radix does not warn.

## Data model

No changes.

## Module shape

- `src/components/base/Dialog.tsx`: `Dialog`, `DialogBody`, and `DialogFooter`; exported from `src/components/base/index.ts`.
- `src/gallery/Gallery.tsx`: a "Dialogs" section with three buttons that open a form dialog (single-line field, dropdown, multi-line field, checkbox, Cancel and Save; Save turns `busy` on for 2 seconds), a dialog without fields (Cancel and Delete), and a dialog with long content.
- Tests: `tests/component/base/Dialog.test.tsx`.
- No new dependency: `Dialog` is part of `radix-ui`.

## Boundaries

- [src/README.md](../../src/README.md): Radix only in `components/base/`, role colors and `font-*` styles only, a new component goes into the gallery in the same commit.
- Docs: the behavior is in [user-interface.md](user-interface.md) 1.3, 2.3, 2.4, and 4.2; section 7 lists Radix UI for dialogs; the roadmap item is checked.
