# Plan: Form fields

Status: Approved (2026-11-19)

## Reference

[design-2026-11-19-12-43-form-fields.md](../design/design-2026-11-19-12-43-form-fields.md)

## Behaviors to test

Tracer through `TextInput`, `tests/component/base/TextInput.test.tsx`:

1. a `TextInput` with a label is found by its label, and typing calls onChange with the text (`FieldFrame`, `TextInput`).

Field frame, through `TextInput`:

2. a required field shows `*` after its label.
3. clicking the label focuses the field.
4. an error is shown under the field, the field is `aria-invalid` and described by the error, and its border is `danger-light`, also on hover.
5. without an error the border is `border-strong` and `text-faint` on hover, and nothing is shown under the field.
6. a disabled field cannot be typed into and is at 50% opacity.
7. a field without a label takes its name from `aria-label`.
8. the label is 4px above the field and the error 4px under it; a labelled field fills the width of its place.
9. a single-line field is as high as a `Select`; the placeholder is `text-faint`.

`TextArea`, same file:

10. a text area is three lines high, cannot be resized, and scrolls longer text; Enter adds a new line.

`filterAmount`, `tests/unit/renderer/amount.test.ts`:

11. a comma becomes a point; characters other than digits and the first point are dropped; pasted `"1 234,50"` gives `"1234.50"`.

`AmountInput`, `tests/component/base/AmountInput.test.tsx`:

12. typing `12,5` gives `12.5`; typing letters or a second point changes nothing.
13. a character typed in the middle is filtered and the caret stays after it.
14. the text is in Numeric style.

`DateField`, `tests/component/base/DateField.test.tsx`:

15. typing a date calls onChange with the text as typed, in Numeric style.
16. the "Choose date" button comes after the text in Tab order and shows its tooltip on hover.
17. clicking "Choose date" opens the calendar (`showPicker` is called).
18. a date picked in the calendar reaches onChange as `YYYY-MM-DD`; a cleared calendar gives an empty text.
19. a disabled date field disables the button; the field is 144px wide.

`ColorField`, `tests/component/base/ColorField.test.tsx`:

20. the swatch shows the color and the hex code next to it in lowercase, Numeric style, `text-secondary`.
21. a color picked in the picker reaches onChange; a disabled field disables the swatch.

`Select`, `tests/component/base/Select.test.tsx`:

22. a `Select` with a label, `required`, and an error shows them like the other fields and fills the width of its place.
23. a `Select` without a label takes its name from `aria-label`; the header's year and currency dropdowns keep their names (App tests stay green).

`FormStack` and `FormRow`, `tests/component/base/FormLayout.test.tsx`:

24. fields in a `FormStack` are 16px apart; two fields in a `FormRow` share the row in halves, 16px apart.

Gallery, `tests/component/gallery.test.tsx`:

25. the Base tab has a Form fields section after Dropdowns with every control in its states.
26. the Form dialog is Add Expense with Date, Amount and Currency in a row, Category, Mandatory and Regular in a row, and Description, and its first field takes the focus.

## Out of scope

- The 500-character limit of the description: Release 4, Expenses page.
- Validation of the dialogs (which errors show when): Release 3, Add / Edit dialogs.
