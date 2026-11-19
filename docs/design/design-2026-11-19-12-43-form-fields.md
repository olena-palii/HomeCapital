# Design: Form fields

Status: Approved (2026-11-19)

## Problem

The Add / Edit and Bulk Update dialogs of Release 3 and later need fields with a label, `*`, and an error text, laid out the same way in every dialog. Only `Select` and `Checkbox` exist so far, and the gallery's sample dialog uses plain `<input>` and `<textarea>` ([user-interface.md 2.5](user-interface.md#25-form-fields), [4.2](user-interface.md#42-add--edit-dialog)).

## Public interface

### Field props (`src/components/base/`)

Every field takes the same props for its label and error:

```ts
export type FieldProps = {
  /** The visible label above the field; with it the field fills the width of its place. */
  label?: string;
  /** Adds `*` after the label. */
  required?: boolean;
  /** Shown under the field; the border turns `danger-light`. */
  error?: string;
  disabled?: boolean;
  /** The accessible name of a field without a visible label. */
  'aria-label'?: string;
  /** Layout only. */
  className?: string;
};
```

- The label is a `<label>` tied to the control, so a click on it focuses the control.
- With an error the control has `aria-invalid` and `aria-describedby` pointing to the error text.
- Fields have no outer margins.

### Controls

```ts
type TextProps = FieldProps & { value: string; onChange: (value: string) => void; placeholder?: string };

export function TextInput(props: TextProps): JSX.Element;
export function TextArea(props: TextProps): JSX.Element;
export function AmountInput(props: TextProps): JSX.Element;
export function DateField(props: TextProps): JSX.Element;
export function ColorField(
  props: Omit<FieldProps, 'error'> & { value: string; onChange: (value: string) => void },
): JSX.Element;
```

| Control       | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `TextInput`   | One line, Body style. `onChange` gets the text as typed.                                                                                                                                                                                                                                                                                                                                                                 |
| `TextArea`    | `rows={3}`, `resize: none`, longer text scrolls; 8px vertical padding.                                                                                                                                                                                                                                                                                                                                                   |
| `AmountInput` | Numeric style. Every change goes through `filterAmount` (below), typed or pasted; the caret stays after the last character the user entered. `onChange` gets the filtered text.                                                                                                                                                                                                                                          |
| `DateField`   | Numeric style, 144px wide (a date and the button). The text is typed freely; `onChange` gets it as typed. A `Calendar` button inside on the right (`aria-label` and tooltip "Choose date", after the text in Tab order) calls `showPicker()` on a visually hidden `<input type="date">` that holds the text when it is a valid date. A picked date reaches `onChange` as `YYYY-MM-DD`; Clear in the calendar gives `''`. |
| `ColorField`  | A native `<input type="color">` drawn as a swatch as high as a field, then the hex code in lowercase, Numeric style, `text-secondary`. `onChange` gets the picked color.                                                                                                                                                                                                                                                 |

Single-line fields (and the swatch) are as high as `Select`: 6px vertical padding, 12px side padding. Look, error, and disabled as in [2.5](user-interface.md#25-form-fields); the calendar button and the swatch are disabled with their field.

`filterAmount(text: string): string` (`src/components/base/amount.ts`, not exported from `index.ts`):

- each `,` becomes `.`;
- every character other than a digit or the first `.` is dropped;
- `"12,5"` → `"12.5"`, `"1.2.3"` → `"1.23"`, `"-5 €"` → `"5"`, `"1 234,50"` → `"1234.50"`.

### `Select`

- `label`, `required`, and `error` as above: with `label` the trigger fills the width of its place instead of the 240px rule.
- The invisible name moves from `label` to `aria-label`. The header's Year, Year A, Year B, and Currency pass `aria-label`; their accessible names stay the same.

### Form layout

```tsx
export function FormStack({ children }: { children: ReactNode }): JSX.Element; // fields one under another, 16px apart
export function FormRow({ children }: { children: ReactNode }): JSX.Element; // two equal columns, 16px apart
```

### Gallery

- Base tab, a new **Form fields** section after Dropdowns: each control empty with a placeholder, filled, with an error, and disabled; a `Select` with a label and an error; a `FormRow`.
- `FormExample` in Dialogs becomes Add Expense: Date; Amount and Currency in a `FormRow`; Category; Mandatory and Regular in a `FormRow`; Description. The temporary `field` class goes away.

## Data model

No changes.

## Module shape

```
src/components/base/
  FieldFrame.tsx     # internal: label, *, error, ids; used by every field and Select
  TextInput.tsx      # TextInput, TextArea
  AmountInput.tsx
  amount.ts          # filterAmount
  DateField.tsx
  ColorField.tsx
  FormLayout.tsx     # FormStack, FormRow
  Select.tsx         # label, required, error, aria-label
  index.ts           # exports the controls, FormStack, FormRow, FieldProps
src/layout/Header.tsx            # aria-label
src/gallery/Gallery.tsx          # Form fields section
src/gallery/DialogExamples.tsx   # Add Expense sample
```

Tests:

- `tests/unit/renderer/amount.test.ts`: new.
- `tests/component/base/`: `TextInput.test.tsx`, `AmountInput.test.tsx`, `DateField.test.tsx`, `ColorField.test.tsx`, `FormLayout.test.tsx` new; `Select.test.tsx` updated.
- `tests/component/gallery.test.tsx`: updated.

## Boundaries

- [src/README.md](../../src/README.md): the fields know nothing about the app; colors through role classes; Radix only in `components/base`; every new component and state in the gallery.
- New rule for `src/README.md`: fields have no outer margins, and a form is laid out with `FormStack` and `FormRow`; pages do not set spacing between fields.
- `showPicker()` is the only browser API boundary; tests spy on it.
