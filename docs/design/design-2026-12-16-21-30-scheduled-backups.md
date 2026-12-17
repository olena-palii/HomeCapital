Status: Approved (2026-12-16)

# Design — Scheduled Backups

Status: Approved (2026-12-16)

## Problem

A backup is made only by hand, from File → Create Backup..., so the data is safe only as long as the user remembers.
The app should write a backup to a folder the user picks, daily or weekly, keep the latest few, and say when one
fails.

## Behavior

- **Off until set.** Settings has a page **Backups**. The schedule is off and no folder is chosen until the user turns
  it on; a new install starts that way. The settings are kept on the computer, in `settings.json` in the folder of
  the app (`app.getPath('userData')`), never in the database, so a restored backup does not bring them along.
- **Fields.**
  - **Back up on a schedule:** on or off; turning it on needs a folder.
  - **Folder:** chosen with the system folder dialog.
  - **Frequency:** Daily or Weekly; Daily by default.
  - **Keep:** how many scheduled backups stay, a whole number from 1 to 100; 3 by default.
- **When.** A backup is due when the schedule is on and a day (Daily) or seven days (Weekly) have passed since the last
  one that succeeded, or none succeeded yet. The app checks after it starts and every hour while it runs. Turning the
  schedule on makes the first backup at once.
- **Back up now** makes a scheduled backup at once. It counts in Keep, and the next one is due a day or a week after
  it. A click clears the result to the right of the button, and the button shows `Backing up...`, disabled, while its
  backup runs and for at least one second, so repeated clicks make one backup. Then it is `Back up now` again and its
  result shows to its right: `✓ Backup created at 09:12:34` in the success color, or `✕ Failed: <reason>` in the
  danger color. The result stays until the next click or until Settings close. A refusal (`Choose a folder first`)
  shows as the error above the button. No backup of the schedule or of Back up now that succeeds shows a toast.
- **The file** is `grand-capital-auto-YYYY-MM-DD-HHmmss-<version>.db`, written as Create Backup writes one
  (`createBackup`, `VACUUM INTO`), and restored by Restore Backup.... A backup never replaces a file: when one of that
  name is already in the folder, the attempt fails with `a file named <name> is already in the folder`.
- **Keep.** After a backup succeeds, the files of the folder named `grand-capital-auto-*.db` beyond Keep are deleted,
  oldest first by their name. No other file of the folder is touched, the backups of Create Backup included. Lowering
  Keep deletes the extra ones at the next backup, not at once.
- **A failure** (folder missing, no access, disk full, a name already taken) is kept as the last attempt with its
  reason. Nothing is deleted. Settings shows it under Last attempt. While Settings are closed, the app shows a toast
  for every failed attempt, `Scheduled backup failed: <reason>`, with **Open Settings**; while they are open, Status
  and the result of Back up now show it, and no toast. The backup is still due, so the next check tries again.
- The snapshots the app takes before a migration or a restore do not change.

```
Settings → Backups
  Back up on a schedule   [on]
  Folder                  ~/Documents/Grand Capital Backups   [Choose...]
  Frequency               Daily ▾
  Keep                    3
  Last backup             2026-12-16 09:12:34
  Last attempt            2026-12-16 10:12:05  Failed: folder not found
  [Back up now]   ✓ Backup created at 09:12:34
```

## Public interface

`BackupSchedule` (in `electron/backup-schedule.ts`), built in `main.ts` with what it needs:

```
new BackupSchedule({ settings: SettingsFile, create: (destPath: string) => void, version: string,
  now: () => Date, files: BackupFolder })
```

- `state(): BackupScheduleState`.
- `update(patch: Partial<BackupScheduleSettings>): Result<BackupScheduleState>`: refused with
  `Choose a folder first` when it would be on without a folder, and `Keep must be a whole number from 1 to 100`.
  Turning it on runs a backup.
- `runNow(): Result<BackupScheduleState>`: refused with `Choose a folder first`.
- `tick(): void`: makes the backup when it is due; `main.ts` calls it after the start and every hour.
- `onFailed(listener: (message: string) => void): void`: told of each failed attempt.

```
BackupScheduleSettings = { enabled: boolean; folder: string | null; frequency: 'daily' | 'weekly'; keep: number }
BackupScheduleState = BackupScheduleSettings & {
  last_backup: string | null;                                   // ISO time of the last success
  last_attempt: { at: string; ok: boolean; message: string | null } | null;
}
```

`SettingsFile` reads and writes one section of `settings.json`; `BackupFolder` lists, deletes, and checks the files of
a folder. Both are small and injected, so the tests run on a temporary folder and a fixed clock.

IPC (allowlisted in `ipc/contract.ts`): `backups:state`, `backups:update`, `backups:chooseFolder` (the system folder
dialog, then `update`), `backups:runNow`, and the main-to-renderer event `backup-failed` with its message.

## Data model

None in the database. `settings.json` gets `{ "backups": BackupScheduleSettings & { last_backup, last_attempt } }`.

## Module shape

- `electron/backup-schedule.ts`: `BackupSchedule`, a module of the main process next to `menu.ts`; not a service,
  as it works on files and the computer, not on the database.
- `electron/settings-file.ts`: `SettingsFile`, the settings of the computer that the main process keeps.
- `main.ts` builds it, calls `tick`, and forwards `onFailed`; `ipc/` registers its channels.
- `src/components/settings/`: the page Backups of `SettingsDialog`; the toast of a failure is shown by `App.tsx`
  while Settings are closed.

## Architecture map

`docs/architecture/grand-capital.c4` adds the module of the scheduled backups in the main process, which uses the
backup of `db`, and its channels at the process boundary.

## Boundaries

- The rules of `electron/README.md` apply: the database file is never changed in place; a scheduled backup is a
  `createBackup` of a connection of its own, as a backup made by hand.
- The renderer reaches the schedule only through `window.api`; `components/settings` stays drawn from props, and the
  calls are made by the page that holds the dialog.
- A file is deleted only by `BackupSchedule`, only in the chosen folder, and only by the name of a scheduled backup.
