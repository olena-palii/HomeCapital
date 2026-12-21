# App Updates

## Purpose

A new version reaches the user without looking for it: the app finds a new published release on GitHub and downloads
it in the background. On Windows and Linux it installs on a restart; on macOS, where the app is not signed, the app
opens the installer, and the user drags the app to Applications.

## Workflow

1. At its start, and once a day while it runs, the app asks GitHub Releases for the latest published release.
   Alternatively, the user clicks **Check for updates** in Settings → General.
2. When the release is newer than the running version, the app downloads it in the background; Settings shows the
   version and the percent downloaded.
3. When the download is complete, Settings shows the install button, and a toast `Version <version> is ready` with the
   same button shows once, if Settings is closed. The button is **Restart to update** on Windows and Linux and
   **Install update** on macOS.
4. Windows and Linux: **Restart to update** quits the app, installs the new version, and starts it. Without a click,
   the new version is installed when the app quits.
5. macOS: **Install update** opens the downloaded installer (the window of the disk image with the app and the
   Applications folder) and quits the app. The user drags the app to Applications, replaces the old one, and starts it.
6. The first start of the new version migrates the database as every start does, keeping the database of before in the
   snapshots.

## Rules

- [ ] **Check for updates automatically** is on for a new install and kept on the computer (`settings.json`), never in
      the database.
- [ ] While it is off, the app never asks GitHub on its own; **Check for updates** still checks.
- [ ] Turning it on checks at once.
- [ ] After a check that found nothing newer, the next automatic check is 24 hours later. A failed check is tried again
      at the next hourly tick.
- [ ] Only published releases count: a draft release reaches no one until it is published.
- [ ] No second check starts while one is checking, while an update downloads, or while one is ready.
- [ ] A failed check or download shows `Could not check for updates: <reason>`: `offline`, `GitHub did not answer`, or
      the first line of the error. The whole error goes to the log.
- [ ] An app run from the sources never checks and says `Only in the installed app.`
- [ ] **What's new** opens the page of the release on GitHub in the browser.
- [ ] macOS: the app downloads the disk image (`.dmg`) of the release into the folder `updates` of the folder of the
      app, removing the installers of earlier updates, and opens it only when its checksum is the one the release
      lists; otherwise the update fails with `the download is damaged`.
- [ ] macOS: when the installer does not open, the app stays open and the update fails with
      `the installer did not open: <reason>`.
- [ ] macOS does not install a downloaded update by itself: without **Install update** the running version stays.
- [ ] The requests of the updates go to GitHub only and do not go through the queue of the
      [online requests](online-requests.md).
