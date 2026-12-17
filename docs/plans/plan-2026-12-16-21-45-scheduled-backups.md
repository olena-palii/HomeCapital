Status: Approved (2026-12-16)

# Plan — Scheduled Backups

Status: Approved (2026-12-16)

## Reference

[design-2026-12-16-21-30-scheduled-backups.md](../design/design-2026-12-16-21-30-scheduled-backups.md)

## Behaviors to test

1. Back up now writes `grand-capital-auto-YYYY-MM-DD-HHmmss-<version>.db` into the folder, a backup Restore Backup
   accepts, and keeps it as the last backup → tests/unit/backups/backup-schedule.test.ts
2. the schedule is off with no folder, Daily, and Keep 3 when `settings.json` has none →
   tests/unit/backups/backup-schedule.test.ts
3. the settings are kept in `settings.json` and read back after a new start → tests/unit/backups/backup-schedule.test.ts
4. turning it on is refused without a folder, and Keep outside 1 to 100 or not whole is refused →
   tests/unit/backups/backup-schedule.test.ts
5. turning it on makes the first backup at once → tests/unit/backups/backup-schedule.test.ts
6. tick makes a backup only when a day (Daily) or seven days (Weekly) passed since the last one, or none was made,
   and nothing while off → tests/unit/backups/backup-schedule.test.ts
7. after a backup only the files named `grand-capital-auto-*.db` beyond Keep are deleted, oldest first; a backup made
   by hand and other files stay → tests/unit/backups/backup-schedule.test.ts
8. a failed backup is kept as the last attempt with its reason, tells `onFailed`, deletes nothing, and the next tick
   tries again; a file of the same name already in the folder is never replaced and fails the attempt →
   tests/unit/backups/backup-schedule.test.ts
9. the backups channels are allowlisted and reach the schedule → tests/unit/ipc/handlers.test.ts
10. the page Backups of Settings shows the settings, Last backup, and Last attempt with its reason →
    tests/component/settings/SettingsDialog.test.tsx
11. the page Backups turns the schedule on and off, chooses the folder, changes Frequency and Keep, and runs Back up
    now, showing a refusal; Back up now is disabled until its answer comes back, and for at least one second after a
    click → tests/component/settings/SettingsDialog.test.tsx
12. a failed scheduled backup shows a toast with Open Settings, which opens the page Backups →
    tests/component/layout/App.test.tsx

## Out of scope

- Encryption of backups.
- Settings of the schedule in the database or in a backup.
- A time of day for the backup, and a backup when the app closes.
- Deleting backups made by hand, and deleting at once when Keep is lowered.
