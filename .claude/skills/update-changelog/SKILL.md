---
name: update-changelog
description: Update CHANGELOG.md for notable changes. Use when adding or changing features, fixing bugs, removing functionality, or bumping the version. Do NOT trigger for pure refactors, test-only changes, or documentation updates.
---

# Update Changelog

Maintain a human-readable, up-to-date `CHANGELOG.md` at the project root. Use `npm version <new> --no-git-tag-version` to bump `package.json` and `package-lock.json` in one step, then update `CHANGELOG.md` to match. If feature behavior was changed during development of unreleased version, update the changelog entry to reflect the final behavior, not intermediate iterations.

## Changelog format

- Follow the [changelog-example.md](references/changelog-example.md) format.
- Group changes by type: Added, Changed, Deprecated, Removed, Fixed, Security.
- Each entry is one high-level idea. Do not enumerate sub-features, options, flags, or implementation details. Don't tack on corollary behaviours (safety branches, error paths, edge cases) with "and" or ";" — those belong in the feature doc, not the changelog.
- Group related operations into a single entry (e.g. "Standard CRUD operations for X" not separate create/read/update/delete entries).
- Include developer-facing technology choices (e.g. ORM, database engine) when they represent a meaningful addition to the stack.
- Do not add a changelog just because refactoring happened — internal type renames, layer splits, and repository reorganisations are not changelog entries.
- Use reverse chronological order (latest changes at the top).
- Include version numbers, release dates, release name for each release section.
- Use an `[Unreleased]` section only while work on a branch is in progress and the version is not set yet. When the version is bumped, rename it to the version heading. `main` has no `[Unreleased]` section.
- Do not use commit logs or auto-generated logs as a substitute.
- Do not include tests or documentation updates as changelog entries.
- Follow semantic versioning principles when categorizing changes.
- Up to 15 words per change entry.

## Examples

**Bad — too granular, exposes internals:**

```
- Generic `DrizzleRepository<T extends BaseTable>` class in `electron/db/repository.ts`. A new `baseTable(name, extra)` factory.
- `batchUpdateCategories` service: applies the same field values (mandatory, regular, type, colour) to many categories in a single atomic call.
- `listCategories` service supporting sort (by name, mandatory, regular, or type, ascending or
  descending), filter (by mandatory, regular, type — combinable), partial case-insensitive name
  search, and pagination with total count and total pages.
- Category type names now consistently prefixed with `Category`: `SortField` →
  `CategorySortField`, `SortOrder` → `CategorySortOrder`.
- Unit tests covering categories CRUD operations, validation, batch update, sorting, filtering, search, pagination.
- Feature documentation at `docs/categories.md`.
```

**Good — high-level, grouped, no internals:**

```
- Drizzle ORM integration for database management.
- Standard CRUD operations for categories.
- Export categories to a tabular format.
```

**Bad — corollary tacked on to a headline feature:**

```
- Automatic database migrations at startup with backup and restore; the app refuses to launch and shows an error dialog if a migration fails.
```

**Good — headline only (the corollary is implied and lives in the feature doc):**

```
- Automatic database migrations at startup with backup and restore.
```

## Semantic Versioning

The version of a branch is preliminary: it says which digit the release changes. `npm run sync:main`, and with it "ready" and "merge", makes it the next one after `main`, in `package.json`, `package-lock.json`, and the heading, and puts the section on top with the date of the day. So do not skip numbers that other open PRs have.

Given a version number MAJOR.MINOR.PATCH, increment the:

- MAJOR version when you make incompatible API changes
- MINOR version when you add functionality in a backward compatible manner
- PATCH version when you make backward compatible bug fixes

## Checklist before finishing

- [ ] Review the latest section and check if there is duplicate or outdated entries. Remove or consolidate as needed.
- [ ] No `[Unreleased]` section is left once the version is set.
- [ ] Verify that version numbers and dates are correct and consistent with `package.json`.
