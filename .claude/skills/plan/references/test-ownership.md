# Test ownership

Every behavior in **Behaviors to test** names the one test file that owns it. A behavior is tested once, in the lowest layer where it is observable. Before naming a file, check which tests already exist in the target folder and in the shared suites.

## Rules

1. **Service level for services.** Test through a real service from `createServices`. No ad-hoc subclasses or harness classes in `tests/unit/core/`. A shared mechanism (a `Field` class, `ConvertedService.write`, `options()`) is tested once, on one real service that uses it.
2. **No tests that repeat configuration.** When services or pages differ only in the values they configure (`duplicateKey`, field defaults, required/optional import fields, aliases, export file name, columns), do not test the shared mechanism again for each of them. Such a test copies the same configuration it checks, so it repeats a wrong setting instead of catching it.
3. **Pages test only what is their own.** A page built on `DataPage` tests its own views, filters, and interactions that `DataPage` does not own. Import wizard mapping, export file names, row actions, `ComboInput`, `ColorField`, and badge dots are owned by their component suites.
4. **Lowest layer for case matrices.** A pure helper or field validator gets its edge cases in its own test. A higher layer gets at most one test that proves the helper is connected, and only when nothing else covers that connection.
5. **One file per behavior in a domain folder.** Before adding a behavior to `<domain>.crud.test.ts`, `.fields`, `.references`, `.import`, and so on, check the sibling files. The same assertion appears in one of them only.
6. **The first behavior is a real one.** The thinnest end-to-end behavior goes into the domain's normal test file and stays there. No `*.tracer.test.ts` files.
7. **Observable state only.** Assert roles, `aria-*`, visible text, and service results. Not Tailwind classes, computed colors, pixel geometry, `Object.keys(row)`, or static config arrays.
8. **Gallery renders only.** `gallery.test.tsx` checks that a section mounts and takes its screenshot. Widget behavior stays in the component suites.

## Plan line format

```md
- the stock filter limits dividends to the chosen stocks → tests/unit/dividends/dividends.fields.test.ts
- Stock suggests the stocks options('stock') gives → tests/component/pages/DividendsPage.test.tsx
```
