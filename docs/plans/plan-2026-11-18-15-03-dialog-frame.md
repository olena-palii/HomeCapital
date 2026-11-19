# Plan: Dialog frame and keyboard

Status: Approved (2026-11-18)

## Reference

[design-2026-11-18-15-03-dialog-frame.md](../design/design-2026-11-18-15-03-dialog-frame.md)

## Behaviors to test

Component tests in `tests/component/base/Dialog.test.tsx`, through what the user sees and does.

Frame:

1. a dialog shows its title, its content, and the buttons of its footer (tracer: Radix Dialog in `src/components/base`, no console warning).
2. clicking X calls onClose.
3. pressing Esc calls onClose.
4. clicking the overlay outside the window does not close the dialog and keeps what was typed.
5. while busy, X is disabled and Esc does not call onClose.

Focus:

6. on open, the focus is on the first field of the content.
7. a dialog without fields focuses X on open.
8. Tab after the last button moves the focus back to the first element inside the dialog.
9. after the dialog closes, the focus returns to the button that opened it.

Enter:

10. Enter in a single-line field clicks the submit button.
11. Enter does nothing while the submit button is disabled.
12. Enter on a focused Cancel button presses Cancel, not the submit button.
13. Enter in a multi-line field adds a new line and does not click the submit button.
14. Enter on a closed dropdown opens its list and does not click the submit button.
15. in a dialog without a submit button, Enter in a single-line field does nothing.

Esc with a dropdown:

16. Esc in an open dropdown closes only the dropdown; a second Esc closes the dialog.

Size:

17. the dialog is 512px wide and at least 24px from every edge of a small window.
18. long content scrolls while the title and the footer stay visible.
    18a. only the body scrolls: the scrolling area ends above the footer.

Gallery (`tests/component/gallery.test.tsx`):

19. the gallery has a "Dialogs" section, and each of its buttons opens its dialog without console errors.

## Out of scope

- The dialogs themselves (Add / Edit, Bulk Update, Confirm Deletion, Cannot Delete, the CSV Import Wizard): their fields, saving, and errors are later roadmap items.
- The save error message box at the top of a dialog: part of the Add / Edit item.
- Animations when a dialog opens or closes.
