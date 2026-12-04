Status: Approved (2026-12-04)

# Plan — Grouped Icon Picker

Status: Approved (2026-12-04)

## Reference

[design-2026-12-04-14-10-grouped-icon-picker.md](../design/design-2026-12-04-14-10-grouped-icon-picker.md)

## Behaviors to test

1. every backend category icon stands in a group, and every icon of the groups is a backend category icon →
   tests/unit/renderer/category-icons.test.ts
2. a category takes an icon the groups add, such as `tractor` → tests/unit/categories/categories.crud.test.ts
3. IconField shows every group under its name, each with its icons in order → tests/component/base/IconField.test.tsx
4. a chip per group, named by its group, scrolls the grid to its group → tests/component/base/IconField.test.tsx
5. the chip of the group at the top of the grid is marked, and the mark follows the scroll →
   tests/component/base/IconField.test.tsx
6. the grid opens scrolled to the chosen icon → tests/component/base/IconField.test.tsx
7. the search matches the label, a keyword, or the group name of an icon, ignoring case →
   tests/component/base/IconField.test.tsx
8. search results keep their groups, show an icon once, leave out a group without results, and disable its chip →
   tests/component/base/IconField.test.tsx
9. the Icon column of Categories shows the icon in text-secondary → tests/component/pages/CategoriesPage.test.tsx
10. the Name column of Categories shows the category as a badge with its icon →
    tests/component/pages/CategoriesPage.test.tsx
11. the Name column of Income Categories shows the category as a badge with its icon →
    tests/component/pages/IncomeCategoriesPage.test.tsx
12. the Icon field of Categories offers the category icon groups → tests/component/pages/CategoriesPage.test.tsx

The current IconField tests (chosen icon on the button, picking, disabled, "No icons", the popup in the window) move
to `groups` and keep their behavior.

## Out of scope

- Ukrainian keywords.
- Icons in reports, chart legends, and the category dropdowns and filters.
