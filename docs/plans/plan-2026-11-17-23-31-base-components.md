# Plan: Base components

Status: Approved (2026-11-17)

## Reference

[design-2026-11-17-23-31-base-components.md](../design/design-2026-11-17-23-31-base-components.md)

## Behaviors to test

Component tests in `tests/component/base/`, through what the user sees and does.

Buttons (`Button.test.tsx`):

1. clicking a button calls its onClick (tracer: `src/components/base`, Radix not yet needed).
2. a disabled button cannot be clicked.
3. a row icon button is found by its label and calls its onClick.
   3a. standard buttons share one width, and wide buttons share a larger one.

Select (`Select.test.tsx`):

4. picking an option calls onChange with its value, and the trigger shows the picked label.
5. the trigger shows the placeholder while there is no value.
6. a disabled option cannot be picked.
7. arrow keys and Enter pick an option, and Esc closes the list without a change.
8. near the bottom of the window the list opens above the trigger.
   8a. the trigger keeps its width whichever option is picked.
   8b. a label longer than 240px is cut in the trigger, shown whole in the list and in a tooltip.

MultiSelect (`MultiSelect.test.tsx`):

9. the trigger shows the all label, the placeholder, the one option's label, or "{N} selected".
10. ticking options calls onChange with the values in option order, and the menu stays open.
11. Select all selects every option, and again selects none.
12. Select all shows a dash while only some options are selected.
    12a. the trigger keeps its width whichever options are ticked.

Checkbox and ToggleGroup (`Checkbox.test.tsx`, `ToggleGroup.test.tsx`):

13. clicking a checkbox or its label calls onChange with the new state.
14. a single toggle group calls onChange with the clicked value, and clicking the selected button keeps it selected.
15. a multiple toggle group adds and removes clicked values.

Tooltip (`Tooltip.test.tsx`):

16. hovering the element shows the tooltip text, and moving away hides it.
    16a. a tooltip near the edge of the window keeps 8px from it.

MessageBox, EmptyState, Spinner (`MessageBox.test.tsx`, `EmptyState.test.tsx`, `Spinner.test.tsx`):

17. an error message box is an alert with its title and text, and a success box is a status.
18. an empty state shows its text.
19. a spinner is a status named "Loading".

## Also in this commit

- `radix-ui` added.
- `src/components/base/index.ts` exporting every component.
- `npm run gallery`: a page with every component in every state (`src/gallery/`, `gallery.html`, `vite.gallery.config.ts`), with a test that it renders without console errors.
- `src/README.md`: the `components/base` folder and the rule that Radix is imported only there.
- Docs: in `docs/design/user-interface.md` section 2 gets the look table of the design, section 7 lists Radix UI, the roadmap item checked.

## Out of scope

- Dialog frame, Enter / Esc / Tab in dialogs: next item.
- Window, header, sidebar: item 4.
- Colors of each variant in tests: the tokens are tested in item 1.
