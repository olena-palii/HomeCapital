# Versions

## Purpose

An import of a JSON file changes many classification rules or statement formats at once. The app keeps a version of
the whole set before and after every import, so any import can be undone, and an earlier set can be brought back or
saved as a file.

## Capabilities

- [Keeping a version](#keeping-a-version): what an import keeps, and when it keeps nothing
- [Save Version](#save-version): keep the current set by hand, before trying a change
- [Restore](#restore): bring back the whole set of a version
- [Download JSON](#download-json): save a version as a file
- [Delete](#delete): remove a version for good
- [Versions dialog](#versions-dialog): the list of versions on both pages

## Global rules

- [ ] The rules and the statement formats have versions of their own. A version of rules holds every rule, the
      built-in rules included; a version of formats holds every format.
- [ ] A version holds what Export JSON writes at that moment: the same file, with institutions, accounts, cards, and
      categories named as a rules file and a formats file name them
      ([Rules file](classification-rules.md#rules-file), [Statement import](transactions.md#statement-import)).
- [ ] Every version has its date and time, its source, the number of rules or formats in it, and its size: the bytes
      of its file in UTF-8.
- [ ] The source of a version says where its set came from:
  - Edits: the set before an import, a restore, or a change by Claude, which holds the edits made on the page since
    the latest version. The first version of a set is Edits too.
  - Saved: the set kept by Save Version.
  - Import: the set after an import of a file in the app, a Replace after the question included.
  - Restore: the set after a restore in the app.
  - MCP: the set after an import or a restore by Claude ([Claude MCP](claude-mcp.md)).
- [ ] Versions kept before 1.3.0 had only the source Manual, which could not tell those sets apart; they show as
      Edits.
- [ ] Versions are kept until the user deletes them; there is no limit on their number or size.
- [ ] Editing, adding, or deleting a rule or a format on its page keeps no version by itself. Save Version keeps the
      set as it is then as Saved; the next import, restore, or change by Claude keeps it as Edits first.
- [ ] A version equal to the latest version of its kind is not kept again.
- [ ] Remove All Data deletes the versions. Export All Data does not write them. A backup holds them, as it holds
      the whole database ([Data storage](data-storage.md)).

---

### Keeping a version

**Purpose.** Make every import reversible.

**Workflow.**

1. User imports a rules file or a formats file.
2. Before it writes, the app keeps the set as it is as a version with the source Edits.
3. After it writes, the app keeps the set as it is now as the newest version with the source Import.

**Rules.**

- [ ] An import that writes nothing keeps no version: one that stops to ask about stored names, one that is
      rejected, and one of only duplicates.
- [ ] A Replace after the question keeps the versions, as the import does.
- [ ] Two imports one after the other keep three versions, not four: Edits, Import, and Import. The set after the
      first is the set before the second.
- [ ] Edits on the page between two imports are kept: the set before the second import differs from the latest
      version, so it is kept as Edits.
- [ ] A restore and a change by Claude keep their versions the same way: Edits before, when it is new, and Restore
      or MCP after.
- [ ] The rules of a new database, of the demo, and of the seed keep no version.

---

### Save Version

**Purpose.** Keep the current set before changing it by hand, so it can be brought back after a try.

**Workflow.**

1. User opens Versions and clicks Save Version.
2. The app keeps the rules or the formats as they are now as the newest version, with the source Saved.
3. The list shows it on top, marked as the same as the current set.

**Rules.**

- [ ] Save Version is disabled while the newest version is the same as the current set: it would keep nothing.
- [ ] A failure is shown in the dialog, and no version is kept.

---

### Restore

**Purpose.** Bring back an earlier set of rules or formats.

**Workflow.**

1. User clicks Restore on a version.
2. The app asks `Restore Version`, naming its date and time, and says the current set is kept as a new version first.
3. On Restore, the app keeps the current set as Edits, makes the set that of the version, and keeps the new set as
   Restore.
4. The page shows the restored rules or formats. Those that could not be restored are listed in an alert dialog,
   `Rule "Pets": Category "Pets" is not found`, under "1 rule was not restored" or "1 format was not restored".

**Rules.**

- [ ] A restore deletes the rules of the user and the formats that are not in the version, and writes every rule and
      format of the version as an import with Replace does. The built-in rules get the values of the version.
- [ ] A rule or a format of the version that names a category, institution, account, or card the database no longer
      has is skipped and listed with its reason; it is never stored with an empty field. A stored one of the same
      name stays as it is. The others are restored.
- [ ] The Edits version kept before a restore can itself be restored, which undoes the restore.
- [ ] A restore that changes nothing keeps no version.
- [ ] A restore of rules writes new proposals for the pending transactions as an import of rules does, auto approval
      included. Records that were already approved stay as they are; to make them again by the restored rules, the
      user deletes their statements and imports them again.
- [ ] After a restore, Export JSON writes the file of the version, but for what was skipped.

---

### Download JSON

**Purpose.** Keep a version outside the app, or edit it and import it again.

**Workflow.**

1. User clicks Download JSON on a version.
2. The app opens the save dialog with `rules-version-YYYY-MM-DD-HHmm.json` or
   `statement-formats-version-YYYY-MM-DD-HHmm.json`, the date and time of the version.
3. The file is saved where the user chose.

**Rules.**

- [ ] The file is the file of the version, byte for byte: Import JSON reads it.
- [ ] Cancel in the save dialog saves nothing.

---

### Delete

**Purpose.** Free the space of versions the user no longer needs.

**Workflow.**

1. User clicks Delete on a version.
2. The app asks `Confirm Deletion` of the version of its date and time; the deletion cannot be undone.
3. On Delete, the version leaves the list, and the total size goes down.

**Rules.**

- [ ] A version is deleted only from the Versions dialog.
- [ ] Deleting a version changes no rule and no format.

---

### Versions dialog

**Purpose.** See every version of a set and act on it from its page.

**Workflow.**

1. User clicks Versions on Classification Rules or on Statement Formats.
2. The dialog lists the versions of that page, newest first.
3. User restores, downloads, or deletes a version, or closes the dialog.

**Rules.**

- [ ] Each row has the date and time, the source, the number of rules or formats, the size, and Restore,
      Download JSON, and Delete.
- [ ] Above the list is the total size of all the versions of that page, whatever the search keeps.
- [ ] Search keeps the versions whose date and time, as the dialog shows it, or source has the text, case ignored.
- [ ] A version equal to the rules or the formats as they are now is marked as the same as the current set; every
      other version is marked as different.
- [ ] With no versions the dialog says `No versions yet`.
- [ ] The dialog is the same on both pages; only its versions and the word rules or formats differ.
