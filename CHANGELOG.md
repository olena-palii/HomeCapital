# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-04-18 - Local data persistence foundation

### Added

- SQLite database layer (`electron/db/`) with `createDb` and `applySchema` functions for local, on-device data storage.
- `accounts` table schema: stores user-created financial accounts with name and creation timestamp.
- `transactions` table schema: stores financial transactions linked to accounts, with amount, optional description, date, and creation timestamp.
- Vitest unit test suite (`tests/unit/db.test.ts`) covering DB initialisation, table creation, and per-test isolation using in-memory databases.
- Test helper (`tests/unit/helpers/db.ts`) for creating isolated in-memory databases in tests.
