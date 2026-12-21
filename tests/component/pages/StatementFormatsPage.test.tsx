import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Locator } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { StatementFormatsPage } from '../../../src/pages/StatementFormatsPage';
import { formatDateTime } from '../../../src/format/formatters';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type FormatRow = Awaited<ReturnType<Api['statementFormats']['list']>>['items'][number];
type StoredFormat = NonNullable<Awaited<ReturnType<Api['statementFormats']['get']>>>;
type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];
type InstitutionChoice = Awaited<ReturnType<Api['institutions']['choices']>>[number];

const USED = new Date(2026, 2, 31, 18, 40).getTime() / 1000;

const cardFormat: StoredFormat = {
  id: 1,
  name: 'Northbank card',
  institution_id: 1,
  account: '4',
  header: ['Date', 'Amount', 'Text'],
  steps: [
    { name: 'Cards', filters: [], columns: { Date: 'date', Amount: 'original_amount' }, fixed: {}, sign: 'as-is' },
    { name: 'Fees', filters: [], columns: { Date: 'date', Amount: 'original_amount' }, fixed: {}, sign: 'invert' },
  ],
  time_zone: 'UTC',
  row_order: 'auto',
  last_used_at: USED,
};

const cardRow: FormatRow = {
  id: 1,
  name: 'Northbank card',
  institution_id: 1,
  institution: 'Northbank',
  account_id: 4,
  account: 'Current •• 1111',
  steps: 2,
  time_zone: 'UTC',
  last_used_at: USED,
};

const savingsRow: FormatRow = {
  id: 2,
  name: 'Savings',
  institution_id: 1,
  institution: 'Northbank',
  account_id: null,
  account: null,
  steps: 1,
  time_zone: 'UTC',
  last_used_at: null,
};

const institution = (id: number, name: string): InstitutionChoice => ({
  id,
  name,
  kind: 'bank',
  code: null,
  created_at: 0,
  updated_at: null,
  origin: 'manual',
});

const account: AccountChoice = {
  id: 4,
  institution_id: 1,
  institution_name: 'Northbank',
  institution_kind: 'bank',
  name: 'Current',
  label: 'Northbank - Current •• 1111',
  currency: null,
  account_number: '26201111',
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
};

const savings: AccountChoice = {
  ...account,
  id: 5,
  name: 'Savings',
  label: 'Northbank - Savings',
  account_number: null,
};

const exchange: AccountChoice = {
  ...account,
  id: 9,
  institution_id: 3,
  institution_name: 'Binance',
  institution_kind: 'exchange',
  name: 'Main',
  label: 'Binance - Main',
  account_number: null,
};

const cards = [
  {
    id: 7,
    account_id: 5,
    institution_id: 1,
    name: 'Black',
    currency: null,
    last_four: '0727',
    status: 'active' as const,
    label: 'Black •• 0727',
    created_at: 0,
    updated_at: 0,
    origin: 'manual' as const,
  },
];

const listOf = (items: FormatRow[]) =>
  vi.fn<Api['statementFormats']['list']>(() =>
    Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }),
  );

const timeZones: ApiStubs['timeZones'] = {
  choices: () =>
    Promise.resolve([
      { name: 'UTC', country: null, region: null, city: 'UTC', offsets: ['+00:00'] },
      { name: 'Europe/Prague', country: 'Czechia', region: 'Europe', city: 'Prague', offsets: ['+01:00', '+02:00'] },
    ]),
  local: () => Promise.resolve('Europe/Prague'),
};

const installApi = (stubs: ApiStubs['statementFormats'] = {}, others: ApiStubs = {}) =>
  installFakeApi({
    ...others,
    statementFormats: { list: listOf([cardRow, savingsRow]), get: () => Promise.resolve(cardFormat), ...stubs },
    institutions: { choices: () => Promise.resolve([institution(1, 'Northbank'), institution(2, 'Southbank')]) },
    accounts: { choices: () => Promise.resolve([account, savings, exchange]) },
    cards: { choices: () => Promise.resolve(cards) },
    timeZones,
  });

const cells = (table: Locator) =>
  [...table.element().querySelectorAll('tbody tr')]
    .map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent ?? '').filter((text) => text !== ''))
    .filter((row) => row.length > 0);

async function chooseInListOutsideDialog(dialog: Locator, dropdown: string, option: string) {
  await dialog.getByRole('combobox', { name: dropdown }).click();
  await browser.getByRole('option', { name: option, exact: true }).click();
}

async function detailsButton(screen: Awaited<ReturnType<typeof render>>, row: string, button: string) {
  await screen.getByRole('table', { name: 'Statement Formats' }).getByText(row).click();
  await screen.getByRole('complementary').getByRole('button', { name: button }).click();
}

describe('Statement Formats page', () => {
  it('the page lists name, institution, account, steps, time zone, and last used, left empty for a format without an account of the file, never used', async () => {
    installApi();
    const screen = await render(<StatementFormatsPage />);
    const table = screen.getByRole('table', { name: 'Statement Formats' });
    await expect.element(table.getByText('Northbank card')).toBeVisible();
    expect([...table.element().querySelectorAll('thead th')].map((cell) => cell.textContent).filter(Boolean)).toEqual([
      'Name',
      'Institution',
      'Account',
      'Steps',
      'Time Zone',
      'Last Used',
    ]);
    expect(cells(table)).toEqual([
      ['Northbank card', 'Northbank', 'Current •• 1111', '2', 'UTC', formatDateTime(USED)],
      ['Savings', 'Northbank', '1', 'UTC'],
    ]);
  });

  it('Statement Formats lists the time zone of a format', async () => {
    installApi({ list: listOf([{ ...cardRow, time_zone: 'Europe/Prague' }, savingsRow]) });
    const screen = await render(<StatementFormatsPage />);
    const table = screen.getByRole('table', { name: 'Statement Formats' });
    await expect.element(table.getByText('Northbank card')).toBeVisible();
    await expect.element(table.getByRole('columnheader', { name: 'Time Zone' })).toBeVisible();
    expect(cells(table)).toEqual([
      ['Northbank card', 'Northbank', 'Current •• 1111', '2', 'Europe/Prague', formatDateTime(USED)],
      ['Savings', 'Northbank', '1', 'UTC'],
    ]);
  });

  it('the title row has Add, Import JSON, Export JSON, and Versions, in this order', async () => {
    installApi();
    const screen = await render(<StatementFormatsPage />);
    await expect.element(screen.getByText('Northbank card')).toBeVisible();
    const title = screen.getByRole('heading', { level: 1 }).element().parentElement?.parentElement as HTMLElement;
    expect([...title.querySelectorAll('button')].map((button) => button.textContent)).toEqual([
      'Add',
      'Import JSON',
      'Export JSON',
      'Versions',
    ]);
  });

  it('Versions opens the format versions; a restore reloads the formats and names the skipped ones', async () => {
    const list = listOf([cardRow, savingsRow]);
    const versionsList = vi.fn<Api['versions']['list']>(() =>
      Promise.resolve({
        versions: [
          { id: 3, kind: 'statement_formats', created_at: USED, source: 'mcp', items: 2, size: 900, current: false },
        ],
        total_size: 900,
      }),
    );
    const restore = vi.fn<Api['versions']['restore']>(() =>
      Promise.resolve({
        ok: true,
        data: {
          items: 1,
          failed: [{ name: 'Wallet', message: 'Institution "Southbank" is not found' }],
          saved_version: 4,
        },
      }),
    );
    installApi({ list }, { versions: { list: versionsList, restore } });
    const screen = await render(<StatementFormatsPage />);
    await expect.element(screen.getByText('Northbank card')).toBeVisible();

    await screen.getByRole('button', { name: 'Versions' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Versions' });
    await expect.element(dialog.getByText('2 formats')).toBeVisible();
    expect(versionsList).toHaveBeenCalledWith('statement_formats');
    await dialog.getByRole('button', { name: 'Restore' }).click();
    await screen.getByRole('dialog', { name: 'Restore Version' }).getByRole('button', { name: 'Restore' }).click();

    const alert = screen.getByRole('dialog', { name: '1 format was not restored' });
    await expect.element(alert.getByText('Format "Wallet": Institution "Southbank" is not found')).toBeVisible();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(1);
  });

  it('Add opens the format editor, and Save adds the format to the list', async () => {
    const create = vi.fn<Api['statementFormats']['create']>((format) =>
      Promise.resolve({
        ok: true,
        data: {
          ...format,
          id: 3,
          time_zone: format.time_zone ?? 'UTC',
          row_order: format.row_order ?? 'auto',
          last_used_at: null,
        },
      }),
    );
    const list = listOf([cardRow]);
    installApi({ create, list });
    const screen = await render(<StatementFormatsPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Statement Format' });
    await dialog.getByRole('textbox', { name: 'Format name' }).fill('Southbank');
    await chooseInListOutsideDialog(dialog, 'Institution', 'Southbank');
    await dialog.getByRole('textbox', { name: 'Columns' }).fill('Booked,Value,Card');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await chooseInListOutsideDialog(dialog, 'Column for Date', 'Booked');
    await chooseInListOutsideDialog(dialog, 'Column for Amount', 'Value');
    await chooseInListOutsideDialog(dialog, 'Column for Account Number', 'Card');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    const calls = list.mock.calls.length;
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(create.mock.lastCall?.[0]).toMatchObject({
      name: 'Southbank',
      institution_id: 2,
      header: ['Booked', 'Value', 'Card'],
      steps: [{ name: 'Transactions', columns: { Booked: 'date', Value: 'original_amount', Card: 'account_number' } }],
    });
    expect(list.mock.calls.length).toBeGreaterThan(calls);
  });

  it('the editor downloads the rows of a sample file no step takes', async () => {
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() => Promise.resolve({ ok: true, data: { saved: false } }));
    installFakeApi({
      statementFormats: { list: listOf([cardRow]) },
      institutions: { choices: () => Promise.resolve([institution(1, 'Northbank'), institution(2, 'Southbank')]) },
      accounts: { choices: () => Promise.resolve([account]) },
      cards: { choices: () => Promise.resolve([]) },
      timeZones,
      files: { saveCsv },
    });
    const screen = await render(<StatementFormatsPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Statement Format' });
    await dialog.getByRole('textbox', { name: 'Format name' }).fill('Southbank');
    await chooseInListOutsideDialog(dialog, 'Institution', 'Southbank');
    await userEvent.upload(
      dialog.getByLabelText('File', { exact: true }),
      new File(['Booked,Value\n2026-03-01,-5\n'], 'south.csv', { type: 'text/csv' }),
    );
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Download' }).click();
    expect(saveCsv.mock.lastCall?.[0]).toMatch(/^statement-formats-unmatched-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(saveCsv.mock.lastCall?.[1]).toEqual([
      ['Booked', 'Value'],
      ['2026-03-01', '-5'],
    ]);
  });

  it('a currency set by hand in a step of the editor is chosen from every currency', async () => {
    installFakeApi({
      statementFormats: { list: listOf([cardRow]) },
      institutions: { choices: () => Promise.resolve([institution(1, 'Northbank'), institution(2, 'Southbank')]) },
      accounts: { choices: () => Promise.resolve([account]) },
      cards: { choices: () => Promise.resolve([]) },
      timeZones,
      currencies: {
        list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 0, defaultCount: 0 }),
        defaultCodes: () => Promise.resolve([]),
      },
    });
    const screen = await render(<StatementFormatsPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Statement Format' });
    await dialog.getByRole('textbox', { name: 'Format name' }).fill('Southbank');
    await chooseInListOutsideDialog(dialog, 'Institution', 'Southbank');
    await dialog.getByRole('textbox', { name: 'Columns' }).fill('Booked,Value');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Add step' }).click();
    await chooseInListOutsideDialog(dialog, 'Column for Currency', 'Set a value');
    await expect
      .element(dialog.getByRole('group', { name: 'Value for Currency' }).getByRole('combobox', { name: 'Currency' }))
      .toBeVisible();
  });

  it('Edit opens the editor with the format, and Save replaces it', async () => {
    const update = vi.fn<Api['statementFormats']['update']>((id, format) =>
      Promise.resolve({
        ok: true,
        data: {
          ...format,
          id,
          time_zone: format.time_zone ?? 'UTC',
          row_order: format.row_order ?? 'auto',
          last_used_at: USED,
        },
      }),
    );
    installApi({ update });
    const screen = await render(<StatementFormatsPage />);
    const table = screen.getByRole('table', { name: 'Statement Formats' });
    await table.getByRole('row').filter({ hasText: 'Northbank card' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Statement Format' });
    await expect.element(dialog.getByRole('textbox', { name: 'Format name' })).toHaveValue('Northbank card');
    await dialog.getByRole('textbox', { name: 'Format name' }).fill('Northbank card 2026');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall).toEqual([
      1,
      expect.objectContaining({
        name: 'Northbank card 2026',
        institution_id: 1,
        account: '4',
        steps: cardFormat.steps,
      }),
    ]);
  });

  it('the editor of a format has Account and Card, opens with the card of the format, empty for a format without one, and saves both', async () => {
    const update = vi.fn<Api['statementFormats']['update']>((id, format) =>
      Promise.resolve({
        ok: true,
        data: {
          ...format,
          id,
          time_zone: format.time_zone ?? 'UTC',
          row_order: format.row_order ?? 'auto',
          last_used_at: USED,
        },
      }),
    );
    installApi({ update });
    const screen = await render(<StatementFormatsPage />);
    const table = screen.getByRole('table', { name: 'Statement Formats' });
    await table.getByRole('row').filter({ hasText: 'Northbank card' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Statement Format' });
    const card = dialog.getByRole('combobox', { name: 'Card' });
    await expect.element(dialog.getByRole('combobox', { name: 'Account' })).toHaveTextContent('Current 26••••1111');
    await expect.element(card).toHaveTextContent('Select card...');
    await dialog.getByRole('combobox', { name: 'Account' }).click();
    await browser.getByRole('option', { name: 'From the rows' }).click();
    await chooseInListOutsideDialog(dialog, 'Card', 'Black •• 0727');
    await expect.element(dialog.getByRole('combobox', { name: 'Account' })).toHaveTextContent('Savings');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall?.[1]).toMatchObject({ account: '5', card: '7' });
  });

  it('a format with a card opens in the editor with its card', async () => {
    installApi({ get: () => Promise.resolve({ ...cardFormat, account: '5', card: '7' }) });
    const screen = await render(<StatementFormatsPage />);
    const table = screen.getByRole('table', { name: 'Statement Formats' });
    await table.getByRole('row').filter({ hasText: 'Northbank card' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Statement Format' });
    await expect.element(dialog.getByRole('combobox', { name: 'Account' })).toHaveTextContent('Savings');
    await expect.element(dialog.getByRole('combobox', { name: 'Card' })).toHaveTextContent('Black •• 0727');
  });

  it('a format opened in the editor shows the account of an exchange its step sets, and Save keeps it', async () => {
    const stored: StoredFormat = {
      ...cardFormat,
      steps: [cardFormat.steps[0], { ...cardFormat.steps[1], name: 'P2P to exchange', fixed: { account_id: '9' } }],
    };
    const update = vi.fn<Api['statementFormats']['update']>(() => Promise.resolve({ ok: true, data: stored }));
    installApi({ get: () => Promise.resolve(stored), update });
    const screen = await render(<StatementFormatsPage />);
    const table = screen.getByRole('table', { name: 'Statement Formats' });
    await table.getByRole('row').filter({ hasText: 'Northbank card' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Statement Format' });
    await dialog.getByRole('button', { name: 'Next' }).click();
    const step = dialog.getByRole('table', { name: 'Steps' }).getByRole('row').filter({ hasText: 'P2P to exchange' });
    await expect.element(step.getByText('Binance - Main', { exact: true })).toBeVisible();
    await step.getByRole('button', { name: 'Edit' }).click();
    await expect
      .element(dialog.getByRole('group', { name: 'Value for Account' }).getByRole('combobox'))
      .toHaveTextContent('Binance - Main');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall?.[1].steps[1].fixed).toEqual({ account_id: '9' });
  });

  it('the account of the file of an exchange goes when another institution is picked, while a step keeps it', async () => {
    const stored: StoredFormat = {
      ...cardFormat,
      institution_id: 3,
      account: '9',
      steps: [{ ...cardFormat.steps[0], fixed: { account_id: '9' } }],
    };
    const update = vi.fn<Api['statementFormats']['update']>(() => Promise.resolve({ ok: true, data: stored }));
    installApi({ get: () => Promise.resolve(stored), update });
    const screen = await render(<StatementFormatsPage />);
    const table = screen.getByRole('table', { name: 'Statement Formats' });
    await table.getByRole('row').filter({ hasText: 'Northbank card' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Statement Format' });
    await chooseInListOutsideDialog(dialog, 'Institution', 'Northbank');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall?.[1].account).toBeUndefined();
    expect(update.mock.lastCall?.[1].steps[0].fixed).toEqual({ account_id: '9' });
  });

  it('a step whose account no longer exists opens in the editor with its account empty', async () => {
    const gone: StoredFormat = {
      ...cardFormat,
      steps: [{ ...cardFormat.steps[0], fixed: { account_id: '99' } }, cardFormat.steps[1]],
    };
    installApi({ get: () => Promise.resolve(gone) });
    const screen = await render(<StatementFormatsPage />);
    const table = screen.getByRole('table', { name: 'Statement Formats' });
    await table.getByRole('row').filter({ hasText: 'Northbank card' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Statement Format' });
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog
      .getByRole('table', { name: 'Steps' })
      .getByRole('row')
      .filter({ hasText: 'Cards' })
      .getByRole('button', { name: 'Edit' })
      .click();
    await expect
      .element(dialog.getByRole('combobox', { name: 'Column for Account', exact: true }))
      .toHaveTextContent('Do not import');
  });

  it('Rename changes the name, and a taken name shows its issue', async () => {
    const update = vi.fn<Api['statementFormats']['update']>((id, format) =>
      Promise.resolve(
        format.name === 'Savings'
          ? { ok: false, issues: [{ field: 'name', message: 'A format with this name already exists' }] }
          : {
              ok: true,
              data: {
                ...format,
                id,
                time_zone: format.time_zone ?? 'UTC',
                row_order: format.row_order ?? 'auto',
                last_used_at: USED,
              },
            },
      ),
    );
    installApi({ update });
    const screen = await render(<StatementFormatsPage />);
    await detailsButton(screen, 'Northbank card', 'Rename');
    const dialog = screen.getByRole('dialog', { name: 'Rename Statement Format' });
    const name = dialog.getByRole('textbox', { name: /^Name/ });
    await expect.element(name).toHaveValue('Northbank card');
    await name.fill('Savings');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByText('A format with this name already exists')).toBeVisible();
    await name.fill('Card');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update.mock.lastCall).toEqual([1, { ...cardFormat, id: undefined, last_used_at: undefined, name: 'Card' }]);
  });

  it('Import JSON loads the list again while the details of a format are open', async () => {
    const list = listOf([cardRow, savingsRow]);
    const importFile = vi.fn<Api['statementFormats']['importFile']>(() =>
      Promise.resolve({ ok: true, data: { imported: 1, replaced: 0, existing: [] } }),
    );
    installApi({ list, importFile });
    const screen = await render(<StatementFormatsPage />);
    await screen.getByRole('table', { name: 'Statement Formats' }).getByText('Northbank card').click();
    await expect.element(screen.getByRole('complementary')).toBeVisible();
    const calls = list.mock.calls.length;
    await userEvent.upload(
      screen.getByLabelText('Formats file'),
      new File([JSON.stringify({ formats: [] })], 'formats.json', { type: 'application/json' }),
    );
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
    await expect.element(screen.getByRole('complementary')).toBeVisible();
  });

  it('Import of a file with stored names asks Replace 2 formats? and replaces them on yes', async () => {
    const importFile = vi.fn<Api['statementFormats']['importFile']>((_text, options) =>
      Promise.resolve({
        ok: true,
        data: options?.replace
          ? { imported: 1, replaced: 2, existing: [] }
          : { imported: 0, replaced: 0, existing: ['Northbank card', 'Savings'] },
      }),
    );
    installApi({ importFile });
    const screen = await render(<StatementFormatsPage />);
    await expect.element(screen.getByText('Northbank card')).toBeVisible();
    const text = JSON.stringify({ formats: [] });
    await userEvent.upload(
      screen.getByLabelText('Formats file'),
      new File([text], 'formats.json', { type: 'application/json' }),
    );
    const question = screen.getByRole('dialog', { name: 'Replace 2 formats?' });
    await expect.element(question.getByText('Northbank card, Savings')).toBeVisible();
    await question.getByRole('button', { name: 'Replace' }).click();
    await expect.element(question).not.toBeInTheDocument();
    expect(importFile.mock.calls).toEqual([[text], [text, { replace: true }]]);
  });
});
