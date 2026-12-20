import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import prettier from 'eslint-config-prettier';
import { noComments } from './scripts/eslint-rules/no-comments.js';

// Module boundaries of electron/README.md and src/README.md, as lint rules.
// A zone is a set of files with what they may not import. A zone that extends another starts from the patterns of
// that zone, drops the ones it allows, and adds its own, so a pattern is written once and reaches every zone below.
// ESLint keeps only the last block that matches a file: declare a zone after the zone it extends.

/** Main-process code: the renderer may import its types only. */
const mainTypesOnly = {
  group: ['@services', '@services/*', '@ipc', '@ipc/*'],
  allowTypeImports: true,
  message: 'The renderer reaches the main process only through window.api; import only types from @services and @ipc.',
};
const noDbOrLogger = {
  group: ['@db', '@db/*', '@logger'],
  message: 'The renderer never imports @db or @logger; take types from @services or @ipc.',
};
/** Code that knows nothing about the main process: not even its types. */
const noMain = {
  group: ['@services', '@services/*', '@ipc', '@ipc/*', '@db', '@db/*', '@logger'],
  message: 'components/, csv/, format/, and styles/ know nothing about the main process: not even its types.',
};
/** The code of the main process, reached around the aliases. */
const noElectron = {
  regex: '^electron(/|$)|^(\\.\\./)+electron(/|$)',
  message: 'The renderer never imports electron or a relative path into electron/; use window.api.',
};
/** A relative path from one layer of the main process into another, or deeper than one level. */
const noRelativeLayers = {
  regex: '^\\.\\./(db|ipc|services|logger|main|menu|preload)(/|$)|^(\\.\\./){2,}',
  message: 'Import another layer through its alias (@db, @services, @ipc, @logger), never by a relative path.',
};
/** Folders that know the app: components stay below them. */
const noAppFolders = {
  regex: '^(\\.\\./)+(pages|layout|gallery|App|main)(/|$)',
  message: 'components/ knows nothing about the app: no imports from pages/, layout/, gallery/, or App.',
};
/** What only shows the app or starts it: nothing of the app imports it. */
const noGalleryOrApp = {
  regex: '^(\\.\\./)+(gallery|App|main)(/|$)',
  message: 'Nothing of the app imports gallery/, App, or main.',
};
const noPages = { regex: '^(\\.\\./)+pages(/|$)', message: 'layout/ never imports pages/: App puts a page in it.' };
/** Helpers: nothing else of the renderer. */
const noRenderer = {
  regex: '^\\.\\./',
  message: 'csv/, format/, and styles/ are helpers: they import nothing else of the renderer.',
};
const radix = { group: ['radix-ui', '@radix-ui/*'], message: 'Radix UI is imported only in components/base.' };
const table = { group: ['@tanstack/react-table'], message: 'TanStack Table is imported only in components/data.' };
const charts = { group: ['recharts'], message: 'Recharts is imported only in components/reports.' };
const toImage = { group: ['html-to-image'], message: 'html-to-image is imported only in pages/reports.' };
const reactLib = {
  group: ['react', 'react-dom', 'react/*', 'react-dom/*'],
  message: 'csv/ and format/ hold pure functions: no React.',
};

const noServices = { group: ['@services', '@services/*'], message: 'This layer is below the services: no @services.' };
const servicesTypesOnly = {
  group: ['@services', '@services/*'],
  allowTypeImports: true,
  message: 'Services are passed in by main: import only their types.',
};
const noDb = { group: ['@db', '@db/*'], message: 'Only services and main import @db.' };
const noIpcOrElectron = {
  group: ['@ipc', '@ipc/*', 'electron'],
  message: 'Only main and ipc import electron, and only main imports @ipc; main passes in what a layer needs.',
};

/**
 * @param folders - the folders of pages/ that a folder of pages/ may import.
 * @returns the pattern that forbids the rest of pages/: its other folders and the pages themselves.
 */
const pagesOnly = (...folders) => ({
  regex: `^\\.\\./(\\.\\./pages/)?(?!\\.\\./${folders.map((folder) => `|${folder}(/|$)`).join('')})`,
  message: `This folder of pages/ imports ${folders.length ? `only ${folders.join('/, ')}/` : 'nothing'} of pages/: pages import it, never the other way.`,
});

const zones = [
  {
    name: 'renderer',
    files: ['src/**/*.{ts,tsx}'],
    forbid: [noElectron, mainTypesOnly, noDbOrLogger, radix, table, charts, toImage],
  },
  {
    name: 'app',
    extends: 'renderer',
    files: ['src/*.{ts,tsx}'],
    forbid: [{ regex: '^\\./gallery(/|$)', message: 'The app never imports gallery/: it is a tool of its own.' }],
  },
  {
    name: 'gallery',
    extends: 'renderer',
    files: ['src/gallery/**/*.{ts,tsx}'],
    forbid: [
      {
        regex: '^(\\.\\./)+pages(/(?!(transfers|accounts|balances|rules)(/|$)).*)?$',
        message:
          'The gallery shows only what pages/ draws from props alone: of pages/ it imports pages/transfers, pages/accounts, pages/balances, and pages/rules.',
      },
      {
        regex: '^(\\.\\./)+(layout|App|main)(/|$)',
        message: 'The gallery shows components, never the frame of the app.',
      },
    ],
  },
  { name: 'layout', extends: 'renderer', files: ['src/layout/**/*.{ts,tsx}'], forbid: [noPages, noGalleryOrApp] },
  { name: 'pages', extends: 'renderer', files: ['src/pages/**/*.{ts,tsx}'], forbid: [noGalleryOrApp] },
  { name: 'pages/shared', extends: 'pages', files: ['src/pages/shared/**/*.{ts,tsx}'], forbid: [pagesOnly()] },
  {
    name: 'pages/accounts',
    extends: 'pages',
    files: ['src/pages/accounts/**/*.{ts,tsx}'],
    forbid: [pagesOnly('shared')],
  },
  {
    name: 'pages/balances',
    extends: 'pages',
    files: ['src/pages/balances/**/*.{ts,tsx}'],
    forbid: [pagesOnly('shared', 'accounts')],
  },
  {
    name: 'pages/rules',
    extends: 'pages',
    files: ['src/pages/rules/**/*.{ts,tsx}'],
    forbid: [pagesOnly('shared', 'fees')],
  },
  { name: 'pages/fees', extends: 'pages', files: ['src/pages/fees/**/*.{ts,tsx}'], forbid: [pagesOnly('shared')] },
  {
    name: 'pages/refunds',
    extends: 'pages',
    files: ['src/pages/refunds/**/*.{ts,tsx}'],
    forbid: [pagesOnly('shared', 'fees')],
  },
  {
    name: 'pages/transfers',
    extends: 'pages',
    files: ['src/pages/transfers/**/*.{ts,tsx}'],
    forbid: [pagesOnly('shared', 'accounts')],
  },
  {
    name: 'pages/data',
    extends: 'pages',
    files: ['src/pages/data/**/*.{ts,tsx}'],
    forbid: [pagesOnly('shared', 'accounts', 'refunds')],
  },
  {
    name: 'pages/transactions',
    extends: 'pages',
    files: ['src/pages/transactions/**/*.{ts,tsx}'],
    forbid: [pagesOnly('shared', 'accounts', 'data')],
  },
  {
    name: 'pages/reports',
    extends: 'pages',
    files: ['src/pages/reports/**/*.{ts,tsx}'],
    allow: [toImage],
    forbid: [pagesOnly('shared')],
  },
  {
    name: 'components',
    extends: 'renderer',
    files: ['src/components/**/*.{ts,tsx}'],
    allow: [mainTypesOnly, noDbOrLogger],
    forbid: [noMain, noAppFolders],
  },
  {
    name: 'components/base',
    extends: 'components',
    files: ['src/components/base/**/*.{ts,tsx}'],
    allow: [radix],
    forbid: [
      {
        regex: '^(\\.\\./)+(components/)?(data|reports|csv)(/|$)',
        message: 'components/base is below components/data, components/reports, and csv/: it imports none of them.',
      },
    ],
  },
  {
    name: 'components/data',
    extends: 'components',
    files: ['src/components/data/**/*.{ts,tsx}'],
    allow: [table],
    forbid: [
      { regex: '^(\\.\\./)+(components/)?reports(/|$)', message: 'components/data never imports components/reports.' },
    ],
  },
  {
    name: 'components/reports',
    extends: 'components',
    files: ['src/components/reports/**/*.{ts,tsx}'],
    allow: [charts],
    forbid: [
      {
        regex: '^(\\.\\./)+(components/)?(data|csv)(/|$)',
        message: 'components/reports never imports components/data or csv/.',
      },
    ],
  },
  {
    name: 'helpers',
    extends: 'renderer',
    files: ['src/csv/**/*.{ts,tsx}', 'src/format/**/*.{ts,tsx}', 'src/styles/**/*.{ts,tsx}'],
    allow: [mainTypesOnly, noDbOrLogger],
    forbid: [noMain, noRenderer],
  },
  {
    name: 'pure helpers',
    extends: 'helpers',
    files: ['src/csv/**/*.{ts,tsx}', 'src/format/**/*.{ts,tsx}'],
    forbid: [reactLib],
  },
  { name: 'main', files: ['electron/**/*.ts'], forbid: [noRelativeLayers] },
  {
    name: 'main top',
    extends: 'main',
    files: ['electron/*.ts'],
    forbid: [
      {
        regex: '^\\./(db|ipc|services)(/|$)|^\\.\\./',
        message: 'A file at the top of electron/ imports a layer through its alias, and nothing outside electron/.',
      },
    ],
  },
  {
    name: 'preload',
    extends: 'main top',
    files: ['electron/preload.ts'],
    forbid: [
      {
        regex: '^(@services|@db|@logger)(/|$)|^@ipc(/(?!contract$).*)?$|^\\.',
        message: 'The preload imports only @ipc/contract, so it gets no main-process code.',
      },
    ],
  },
  {
    name: 'demo',
    extends: 'main',
    files: ['electron/demo/**/*.ts'],
    forbid: [
      { group: ['electron'], message: 'The demo never imports electron: main passes in the switch of the database.' },
      { group: ['@ipc', '@ipc/*'], allowTypeImports: true, message: 'The demo imports only types of @ipc.' },
    ],
  },
  { name: 'ipc', extends: 'main', files: ['electron/ipc/**/*.ts'], forbid: [servicesTypesOnly, noDb] },
  {
    name: 'ipc/contract',
    extends: 'ipc',
    files: ['electron/ipc/contract.ts'],
    forbid: [
      {
        regex: '^(@logger|@ipc|electron)(/|$)|^\\.',
        message: 'The contract is bundled into the preload: no main-process code, only types of the services.',
      },
    ],
  },
  { name: 'db', extends: 'main', files: ['electron/db/**/*.ts'], forbid: [noServices, noIpcOrElectron] },
  {
    name: 'db/schema',
    extends: 'db',
    files: ['electron/db/schema/**/*.ts'],
    forbid: [
      { regex: '^\\.\\./|^@db(/(?!schema(/|$)).*)?$', message: 'The schema imports nothing else of electron/db.' },
    ],
  },
  {
    name: 'db/seed',
    extends: 'db',
    files: ['electron/db/seed/**/*.ts'],
    allow: [noServices],
    forbid: [
      servicesTypesOnly,
      {
        regex: '^\\.\\./|^@db(/|$)',
        message: 'The seed loads its data through the services: it imports nothing else of electron/db.',
      },
    ],
  },
  { name: 'services', extends: 'main', files: ['electron/services/**/*.ts'], forbid: [noIpcOrElectron] },
  {
    name: 'services/core',
    extends: 'services',
    files: ['electron/services/core/**/*.ts'],
    forbid: [
      { group: ['@db', '@db/*'], allowTypeImports: true, message: 'The service core imports only types from @db.' },
      {
        regex: '^@services(/|$)|^\\.\\./',
        message: 'The service core is below the domain services: it imports none of them.',
      },
    ],
  },
  {
    name: 'services/clients',
    extends: 'services',
    files: ['electron/services/clients/**/*.ts'],
    forbid: [noDb, noServices],
  },
  {
    name: 'services/clients top',
    extends: 'services/clients',
    files: ['electron/services/clients/*.ts'],
    forbid: [{ regex: '^\\.\\./', message: 'API clients import nothing of the services around them.' }],
  },
  {
    name: 'logger',
    extends: 'main top',
    files: ['electron/logger.ts'],
    forbid: [
      {
        regex: '^(@services|@db|@ipc|electron)(/|$)|^\\.',
        message: '@logger depends on nothing in the app and never imports electron.',
      },
    ],
  },
];

/**
 * @param zones - the zones, each declared after the zone it extends.
 * @returns one config block per zone, with every pattern the zone forbids.
 */
const boundaryBlocks = (zones) => {
  const patterns = new Map();
  return zones.map(({ name, extends: parent, files, forbid = [], allow = [] }) => {
    if (patterns.has(name)) throw new Error(`Boundary zone ${name} is declared twice`);
    if (parent && !patterns.has(parent)) throw new Error(`Boundary zone ${name} extends ${parent}, declared later`);
    const inherited = (patterns.get(parent) ?? []).filter((pattern) => !allow.includes(pattern));
    patterns.set(name, [...inherited, ...forbid]);
    return {
      files,
      rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns: patterns.get(name) }] },
    };
  });
};

/** components/ and the helpers get what they show through props and arguments. */
const noWindowApi = {
  files: [
    'src/components/**/*.{ts,tsx}',
    'src/csv/**/*.{ts,tsx}',
    'src/format/**/*.{ts,tsx}',
    'src/styles/**/*.{ts,tsx}',
  ],
  rules: {
    'no-restricted-properties': [
      'error',
      {
        object: 'window',
        property: 'api',
        message: 'Only layout/ and pages/ call window.api; take the data as props.',
      },
    ],
  },
};

const boundaries = [...boundaryBlocks(zones), noWindowApi];

const commentFreeAreas = {
  files: [
    'electron/services/core/**/*.ts',
    'electron/services/clients/**/*.ts',
    ...[
      'transactions',
      'proposals',
      'rates',
      'fees',
      'rules',
      'built-in-rules',
      'approvals',
      'transaction-links',
      'investment-reports',
      'tax-fee-reports',
      'expense-reports',
      'income-reports',
      'capital-reports',
      'cash-flow-reports',
      'debt-reports',
      'comparison-reports',
      'portfolio-valuation',
      'balance-checks',
      'account-balances',
      'balances',
      'rate-coverage',
      'taxes-due',
    ].map((service) => `electron/services/${service}.ts`),
  ],
  plugins: { code: { rules: { 'no-comments': noComments } } },
  rules: { 'code/no-comments': 'error' },
};

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-electron',
      'release',
      'test-results',
      'node_modules',
      // Git worktrees of other sessions nested in this checkout
      '.claude/worktrees',
      // Data and logs of a development run from a git worktree
      '.dev-data',
      '.dev-logs',
      '**/*.js',
      '**/*.cjs',
      '**/*.mjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        project: ['./tsconfig.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  ...boundaries,
  commentFreeAreas,
  prettier,
);
