Status: Approved (2026-12-04)

# Plan — Category Icons

Status: Approved (2026-12-04)

## Reference

[design-2026-12-04-12-38-category-icons.md](../design/design-2026-12-04-12-38-category-icons.md)

## Behaviors to test

1. a category created with an icon returns that icon from get → tests/unit/categories/categories.crud.test.ts
2. a category created without an icon gets `tag` → tests/unit/categories/categories.crud.test.ts
3. update changes the icon and keeps the other fields → tests/unit/categories/categories.crud.test.ts
4. an icon outside the list is rejected with `Invalid icon: <value>. Expected one of the category icons` →
   tests/unit/categories/categories.validate.test.ts
5. an empty icon in an update fails with `Icon is required` → tests/unit/categories/categories.validate.test.ts
6. batch update sets the icon on the selected categories → tests/unit/categories/categories.batch.test.ts
7. batchValues gives the icon the selected categories share, none when they differ →
   tests/unit/categories/categories.batch.test.ts
8. export writes the icon key → tests/unit/categories/categories.export.test.ts
9. import reads the icon ignoring case and surrounding spaces → tests/unit/categories/categories.import.test.ts
10. import gives `tag` to a row with a blank icon or no icon column →
    tests/unit/categories/categories.import.test.ts
11. an imported row with an unknown icon fails with the icon error, and the other rows are imported →
    tests/unit/categories/categories.import.test.ts
12. Unknown has the icon `tag` and its icon cannot be changed → tests/unit/categories/categories.unknown.test.ts
13. an income category stores and returns its icon, `tag` by default →
    tests/unit/income-categories/income-categories.crud.test.ts
14. a listed expense has the icon of its category as `category_icon`, none for Unknown →
    tests/unit/expenses/expenses.list.test.ts
15. a listed income has the icon of its category as `category_icon` → tests/unit/incomes/incomes.fields.test.ts
16. every seed category has an icon of the list → tests/seed/seed-files.test.ts
17. IconField shows the chosen icon on its button, named by its label → tests/component/base/IconField.test.tsx
18. IconField opens a grid of every choice, each named by its label, the chosen one marked →
    tests/component/base/IconField.test.tsx
19. typing in the search of IconField leaves the choices whose label matches, and a message when none does →
    tests/component/base/IconField.test.tsx
20. picking an icon calls onChange with its key and closes the popover → tests/component/base/IconField.test.tsx
21. a disabled IconField does not open → tests/component/base/IconField.test.tsx
22. a badge with a color and an icon shows the icon in place of the dot; with a color only it keeps the dot →
    tests/component/data/DataTable.test.tsx
23. every key of the backend list has an icon and a label in categoryIconChoices →
    tests/unit/renderer/category-icons.test.ts
24. Categories shows the Icon column, and Add / Edit saves the picked icon → tests/component/pages/CategoriesPage.test.tsx
25. Categories Bulk Update offers Icon and sends the picked icon → tests/component/pages/CategoriesPage.test.tsx
26. Income Categories Add / Edit saves the picked icon → tests/component/pages/IncomeCategoriesPage.test.tsx
27. the Category badge of Expenses shows the category icon → tests/component/pages/ExpensesPage.test.tsx
28. IconField is in the gallery → tests/component/gallery.test.tsx (section mounts)

## Out of scope

- Icons in reports, chart legends, and the category dropdowns and filters of records.
- Any icon outside the curated list, and user-uploaded icons.
- Picking an icon automatically from the category name.
