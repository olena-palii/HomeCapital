Status: Approved (2026-12-04)

# Design — Grouped Icon Picker

## Problem

The icon field offers 85 icons in one flat grid: too few for the categories people keep, and hard to scan. Icons
sorted into named groups, with a way to jump between them, make the right one quick to find. In the tables, the
icon of a category is hard to see in its own color without a background, and the Name column shows plain text
where every other table shows the category as a badge.

## Public interface

No service method changes. `CategoryService` and `IncomeCategoryService` take a longer `categoryIcons` list (in
`electron/db/schema/enums.ts`): every icon of the groups below, the 85 current keys among them, so stored values stay
valid and no migration is needed. Validation, defaults, import, and export are unchanged.

`IconField` (in `src/components/base/IconField.tsx`) takes groups in place of a flat list:

```ts
type IconChoice<T extends string> = { value: T; label: string; icon: LucideIcon; keywords?: readonly string[] };
type IconGroup<T extends string> = { name: string; icon: LucideIcon; choices: readonly IconChoice<T>[] };
type IconFieldProps<T extends string> = FieldProps & {
  value: T;
  onChange: (value: T) => void;
  groups: readonly IconGroup<T>[];
};
```

An icon may stand in several groups (`bike` in Transport and Fitness).

### Picker behavior

- The popup is 440px wide, so 15 chips fit in a row: the search field, a row of group chips, and one grid of 10 columns that scrolls,
  with every group under its name as a heading. It is never taller than the room the window leaves, and the grid is
  at most 320px high.
- A chip is a 28px icon button named by its group, with the name in a tooltip. A click scrolls the grid to its group.
  The chip of the group at the top of the grid is marked (`aria-current`), and it follows the scroll.
- The grid opens scrolled to the chosen icon, in its first group.
- The search matches the label, the keywords, and the group name of an icon, ignoring case. The results keep the
  groups and their headings; an icon shows once, in the first group it matches in; a group without results is left
  out, and its chip is disabled. "No icons" when nothing matches.
- Each group is a `role="group"` named by its group; each icon a button named by its label, `aria-pressed` for the
  chosen one, as today. Picking an icon calls `onChange` and closes the popup.

### Category display

- The Icon column of Categories and Income Categories, and the Icon line of Category Details, show the icon in
  `text-secondary`, as the button of the Icon field does, named by its label.
- The Name column of Categories and Income Categories shows the category as a badge, as the Category column of
  Expenses and Incomes does: the icon in the category color on a 12% tint of it. It keeps its sort and its 240px
  width.

### The groups

Labels are English, as the rest of the interface; keywords add other words a search finds an icon by.

| Group         | Chip icon         | Icons                                                                                                                                                                                                                                              |
| ------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finance       | `piggy-bank`      | wallet, wallet-cards, piggy-bank, banknote, coins, hand-coins, credit-card, landmark, vault, chart-line, chart-pie, trending-up, percent, badge-percent, circle-dollar-sign, euro, bitcoin, scale                                                  |
| Transport     | `car`             | car, car-front, car-taxi-front, bus, bus-front, train-front, tram-front, cable-car, plane, bike, motorbike, fuel, circle-parking, map-pin, route, ship, sailboat, truck                                                                            |
| Shopping      | `shopping-bag`    | shopping-cart, shopping-basket, shopping-bag, store, tag, package, gift, shirt, footprints, watch, glasses, gem, smartphone, laptop, headphones, tv                                                                                                |
| Groceries     | `apple`           | apple, banana, grape, citrus, cherry, carrot, salad, beef, drumstick, ham, fish, egg, milk, wheat, croissant, sandwich, cookie, candy, donut, cake-slice, ice-cream-cone, coffee, cup-soda, wine, beer, utensils, chef-hat, pizza, hamburger, soup |
| Home          | `house`           | house, sofa, armchair, bed, lamp, lamp-desk, lightbulb, bath, shower-head, washing-machine, refrigerator, microwave, fan, heater, door-open, key-round, wrench, hammer, paint-roller, brush-cleaning, trash-2, plug                                |
| Health        | `heart-pulse`     | heart-pulse, activity, pill, syringe, stethoscope, thermometer, bandage, hospital, cross, brain, eye, ear, bone                                                                                                                                    |
| Beauty        | `sparkles`        | scissors, sparkles, sparkle, spray-can, droplets, bubbles, flower, brush, paintbrush, hand, smile, gem                                                                                                                                             |
| Entertainment | `ticket`          | ticket, film, clapperboard, popcorn, drama, music, mic, guitar, headphones, gamepad-2, dices, puzzle, camera, palette, party-popper, tv                                                                                                            |
| Bills         | `receipt`         | receipt, receipt-text, receipt-euro, file-text, scroll-text, calendar-days, zap, droplet, flame, wifi, router, phone, smartphone, cloud, code, shield, umbrella, house, mail                                                                       |
| Fitness       | `dumbbell`        | dumbbell, biceps-flexed, bike, footprints, person-standing, trophy, medal, volleyball, goal, timer, waves-ladder, mountain, heart-pulse                                                                                                            |
| Relaxation    | `tree-palm`       | tree-palm, luggage, hotel, tent, tent-tree, mountain-snow, sun, cloud-sun, moon, waves, sailboat, map, bath, glass-water, book-open, coffee                                                                                                        |
| Education     | `graduation-cap`  | graduation-cap, book-open, book-open-text, library, notebook-pen, pencil, school, languages, calculator, microscope, presentation, backpack, award, laptop                                                                                         |
| Family        | `users`           | baby, users, users-round, heart, hand-heart, hand-helping, church, cake, toy-brick, puzzle, dog, cat, paw-print, house-heart, gift                                                                                                                 |
| Farm          | `tractor`         | tractor, wheat, sprout, leaf, shrub, flower-2, flower, hop, apple, carrot, egg, milk, bean, shovel, warehouse, fence, rabbit, bird, fish, tree-pine                                                                                                |
| Other         | `circle-ellipsis` | tag, folder, star, bookmark, flag, box, globe, settings, briefcase, building-2, rocket, anchor, circle-ellipsis, circle-help                                                                                                                       |

233 icons in all, every name checked against lucide-react 1.71.0. `categoryIcons` lists each once, in the
order of their first group.

## Data model

None. `categoryIcons` grows; the `icon` column is text and keeps its default `tag`.

## Module shape

- `electron/db/schema/enums.ts` — the longer `categoryIcons`.
- `src/pages/shared/category-icons.ts` — `categoryIconGroups`: the groups above, each icon with its label and
  keywords, from a `Record<CategoryIcon, [LucideIcon, string, keywords?]>` so a backend key without an icon fails to
  compile; `categoryIcon(value)` as today.
- `src/components/base/IconField.tsx` — the grouped picker, with the grouped search as a function of its own.
- `src/pages/shared/CategoryIconCell.tsx` — `text-secondary` in place of the category color.
- `src/pages/CategoriesPage.tsx`, `IncomeCategoriesPage.tsx` — `groups` for the Icon field; the Name column becomes a
  badge with the category color and icon and a 240px least width.
- `src/gallery/pages/Fields.tsx` — the Icon field with groups, and one with a long list.
- `docs/design/user-interface.md` — the Icon field, the Icon and Name columns.

## Architecture map

None.

## Boundaries

- `components/` knows nothing about the app (src/README.md): `IconField` takes the groups as props; which icons and
  groups categories offer lives in `pages/shared`.
- Colors only through role classes (src/README.md): the Icon column uses `text-text-secondary`; the badge takes the
  category color as the backend returns it, as today.
