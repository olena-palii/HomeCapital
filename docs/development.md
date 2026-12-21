# Development

Electron, React, TypeScript, Vite, Tailwind CSS, SQLite with Drizzle ORM. Code: [electron/README.md](../electron/README.md)
(main process), [src/README.md](../src/README.md) (renderer), [Architecture](architecture.md) (layers).

## Commands

```bash
npm run dev          # dev server with hot reload
npm run gallery      # every base component in every state, in the browser
npm run architecture # architecture diagrams in the browser (LikeC4)
npm run build        # production build (tsc + vite + electron-builder)
npm run typecheck    # TypeScript type checking
npm run lint         # ESLint
npm run format       # Prettier on src/, electron/, tests/, and the docs
npm run db:generate  # generate a Drizzle SQL migration from schema changes
npm run rebuild      # rebuild native modules (better-sqlite3) for Electron
npm test             # unit and component tests (Vitest, run once)
npm run test:watch   # unit and component tests (Vitest, watch mode)
npm run test:seed    # the seed files load through the services
npm run test:contract # one tiny test per real online client
npm run test:performance # performance tests on light data, about 10,000 transactions
npm run test:performance:heavy # performance tests on the full data (up to 200,000 transactions), one file at a time
npm run test:e2e     # end-to-end tests (Playwright), app window hidden; run `npm run build` first
npm run test:e2e:show # end-to-end tests with the app window shown
npm run screenshots  # the screenshots of the docs, made of the demo in the built app, window hidden
npm run check:links  # every link between the docs names a file and a heading that exist
npm run check:circular # no circular imports
npm run sync:main    # bring main into the branch; version, changelog, and migration number on top of it
npm run check:release # check the version, changelog, pull request, and migration of the branch
npm run check:full   # every code check of the Quality gate here: lint, types, all tests, build, e2e
npm run pr:ready     # sync, check the release, push, and open a ready pull request of the branch
npm run pr:merge     # squash-merge the pull request of the branch, synced again when main moved
```

A dev run from a git worktree keeps its database in `.dev-data` and logs in `.dev-logs` inside the worktree, so
branches with different migrations do not share one database. A run from the main checkout uses the system app folders.

## Checks

- **Before each commit** (Claude Code hook, `.claude/hooks/check-before-commit.sh`): Prettier on changed files, ESLint
  and TypeScript with caches in `node_modules/.cache`, circular imports. A type-aware lint rule may still break in an
  unchanged file; the Quality gate finds it.
- **Before a pull request opens, and before a push to a branch with one** (`.claude/hooks/check-before-pr.sh`): release
  check and pull request description.
- **Quality gate** (GitHub Actions, `.github/workflows/ci.yml`): every check on every push to a pull request, in
  parallel jobs: release check, lint, types, circular imports; unit, component, and seed tests in shards; build and e2e
  in two shards. Jobs unpack `node_modules` and Chromium from the caches of `.github/workflows/cache.yml`, which the
  first job starts when main has none for the dependencies of the pull request. A pull request merges only after
  passing on a branch up to date with main.
- `npm run check:full` runs every code check of the gate locally. The build runs after unit tests and before e2e,
  because it rebuilds better-sqlite3 for Electron.
- `cache.yml` runs only on main: a pull request reads the caches of main, not of other pull requests. Its key hashes
  `.nvmrc` and `package-lock.json` without the app version, so a version bump keeps the caches.
- `demo` tests have their own Vitest project, since each takes seconds. Release-flow tests run after all others, since
  tests that wait for a delay time out beside their git and drizzle-kit processes.
- Comments: `npm run lint` fails on any comment in code (`code/no-comments`, and `scripts/check-comments.ts` for YAML,
  shell, JS, CSS, HTML); a tool directive states its reason. `scripts/strip-comments.ts` removes comments from
  TypeScript and checks that code tokens stay the same.

Hooks run only on Claude Code commands, not on git commands typed by hand.

## Tests

- **Unit** (`tests/unit/`, Vitest in Node): services on an in-memory database, checked through method results; IPC
  handlers on a fake `ipcMain.handle`. `electron` is never imported.
- **Release flow** (`tests/unit/release-flow/`): commands of `scripts/release-flow/` on real git and drizzle-kit in
  temporary folders, with a fake `gh` and fake checks. Never reach GitHub or this repository.
- **Component** (`tests/component/`, Vitest browser mode in Playwright Chromium): renderer components with a fake
  `window.api`. Needs `npx playwright install chromium` once.
- **E2E** (`tests/e2e/`, Playwright): the built app with a fresh data and logs folder and a hidden window, the whole
  chain renderer → preload → main → service. Smoke tests and main flows, not every UI state.

## Claude MCP in development

`npx vite build` builds the MCP proxy, `dist-electron/mcp-proxy.mjs`, after the main bundle. A development run shows in
Settings > Claude MCP a config with the Electron binary of `node_modules` and the socket of its own data folder (in the
temp folder when the path of `.dev-data` is too long for a socket), so Claude Desktop can be pointed at a worktree.
The e2e test of the proxy runs it the same way ([Claude MCP](claude-mcp.md)).

## How it is built

Written with AI coding agents ([Claude Code](https://claude.com/claude-code)) in small releases, each with a design, a
plan, tests first, and docs. The steps are [skills](../.claude/skills/) of this repository:

- `grill-me`: interview about an idea until decisions are clear.
- `plan`: design and plan, approved before any code. Temporary working files, not kept in the repository.
- `tdd`: build the plan one behavior at a time, failing test first.
- `refactor`: clean up once behaviors pass.
- `document-feature`: the feature doc, with what lasts of its design and plan.
- `update-changelog`: add the release to the [changelog](../CHANGELOG.md).
- `pull-request`: open, check, and merge the pull request.
- `backfill-tests`: add tests for behavior that has none.

[rtk](https://github.com/rtk-ai/rtk) keeps command output short, to save tokens.
