Status: Approved (2026-12-17)

# Plan — Ready for Everyday Use

Status: Approved (2026-12-17)

## Reference

[design-2026-12-17-23-24-ready-for-use.md](../design/design-2026-12-17-23-24-ready-for-use.md)

## Behaviors to test

1. generating the demo into an empty database gives transactions from January 1 three years back to yesterday, and
   two generations on the same day are equal → tests/unit/demo/demo.generate.test.ts
2. the demo is imported through statements: its transactions have records and approvals, a few stay Pending, and
   the rules of the demo propose for them → tests/unit/demo/demo.generate.test.ts
3. the demo has what the reports show: UAH in the first year and CZK after, EUR in Cash, a lower third year,
   investments with dividends and taxes, a Borrowed and a Lent debt, transfers, a refund, and commissions →
   tests/unit/demo/demo.generate.test.ts
4. the demo has stored rates and stock prices for every day of its period, so no record is unconverted →
   tests/unit/demo/demo.generate.test.ts
5. Open Demo generates `demo.db` when it is missing and opens it as it is when it exists, never writing the own
   database → tests/unit/demo/demo-database.test.ts
6. a demo that cannot be opened is deleted and generated again → tests/unit/demo/demo-database.test.ts
7. Open My Data switches back and keeps `demo.db`; the app starts on the database it was on, kept in
   `settings.json` → tests/unit/demo/demo-database.test.ts
8. Remove Demo deletes `demo.db` and switches to the own database → tests/unit/demo/demo-database.test.ts
9. scheduled backups and Back up now do nothing while paused → tests/unit/backups/backup-schedule.test.ts
10. the demo channels are allowlisted and reach `DemoDatabase` → tests/unit/ipc/handlers.test.ts
11. the demo bar shows while the demo is open, with Open My Data and Remove Demo, and Remove Demo asks first →
    tests/component/layout/App.test.tsx
12. Settings → Backups says Paused while the demo is open → tests/component/settings/SettingsDialog.test.tsx
13. the import wizard warns that the import goes into the demo data → tests/component/data/import (the wizard suite)
14. Open Demo, the bar, Open My Data, and Remove Demo work in the built app →
    tests/e2e/app.spec.ts
15. `npm run check:links` fails on a link to a missing file or heading, and passes on the docs →
    tests/unit/scripts/check-links.test.ts
16. the welcome question shows only on the launch that created the own database, until it is answered; Open Demo
    opens the demo and Start with My Data keeps the own data → tests/unit/demo/demo-database.test.ts,
    tests/component/layout/App.test.tsx, tests/e2e/app.spec.ts
17. the folder of the old name moves to the new one with one rename when only it exists; when both exist the new one
    is used and the old one is left as it is; without either the app makes a new database →
    tests/unit/data-folder/data-folder.test.ts
18. scheduled backups get the new name, and those of the old name count in Keep and are deleted first →
    tests/unit/backups/backup-schedule.test.ts

Not tested as behaviors, done and checked by hand:

- `npm run screenshots` writes the screenshots into `docs/screenshots/`, without the demo bar.
- The README, the review of every doc, and their screenshots.
- The texts of Remove All Data and the disabled Restore Backup in the File menu, which `menu.ts` builds.
- Version 1.0.0 and its changelog section.
- The installer, built with `npm run build` and installed by the user on an empty database.

## Out of scope

- Making the repository public, and cleaning its git history.
- A change of the seeds.
- An offer of the demo on an empty page.
- A check whether the demo changed before Remove Demo.
