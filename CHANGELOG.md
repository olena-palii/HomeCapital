# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.0] - 2026-05-03 - Currencies

### Added

- Pre-populated catalog of ISO 4217 currencies.
- Mark, unmark, and reorder default currencies.

## [0.2.0] - 2026-05-03 - Category management

### Added

- Drizzle ORM integration for database management.
- Standard CRUD operations for categories.
- Export categories to a tabular format.
- Import categories from a tabular format.
- Automatic database migrations at startup with backup and restore.

### Changed

- Upgraded toolchain: React 19, Electron 41, Vite 8, TypeScript 6, ESLint 9 flat config.

## [0.1.0] - 2026-04-18 - Local data persistence foundation

### Added

- Local SQLite database for private, on-device data storage.
