import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { InstitutionDto } from '@services';
import { InstitutionsPage } from '../../../src/pages/InstitutionsPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';

/** A stored institution. */
const institution = (
  id: number,
  name: string,
  kind: InstitutionDto['kind'],
  code: string | null = null,
): InstitutionDto => ({ id, name, kind, code, created_at: 0, updated_at: 0, origin: 'manual' });

/** An `institutions.list` that answers with these rows and records every request. */
const listStub = (items: InstitutionDto[]) =>
  vi.fn<Api['institutions']['list']>(() =>
    Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }),
  );

const rows = [
  institution(1, 'Interactive Brokers', 'broker', 'IBKR'),
  institution(2, 'Monobank', 'bank'),
  institution(3, 'XTB', 'broker', 'XTB'),
];

/** The fake API of the page: the given `institutions` methods, and IBKR as the only statement format. */
const installApi = (methods: Partial<Api['institutions']>) => installFakeApi({ institutions: { ...methods } });

describe('Banks & Brokers page', () => {
  it('shows the title "Banks & Brokers" and the columns Kind (a badge with the icon and the name), Name, Code, without Cash', async () => {
    const list = listStub(rows);
    installApi({ list });

    const screen = await render(<InstitutionsPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Banks & Brokers');
    const table = screen.getByRole('table', { name: 'Banks & Brokers' });
    await expect.element(table.getByText('Monobank')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Kind', 'Name', 'Code']);
    const badges = [...table.element().querySelectorAll('[data-badge]')];
    expect(badges.map((badge) => badge.textContent)).toEqual(['Broker', 'Bank', 'Broker']);
    expect(badges.every((badge) => badge.querySelector('svg'))).toBe(true);
    // A bank and a broker have icons of their own.
    expect(badges[0].querySelector('svg')!.innerHTML).toBe(badges[2].querySelector('svg')!.innerHTML);
    expect(badges[0].querySelector('svg')!.innerHTML).not.toBe(badges[1].querySelector('svg')!.innerHTML);
    expect(list.mock.calls[0]?.[0]).toMatchObject({ sortBy: 'name', sortOrder: 'asc' });
    await expect.element(table.getByText('Cash')).not.toBeInTheDocument();
  });

  it('the Kind filter limits the list to banks or brokers', async () => {
    const list = listStub(rows);
    installApi({ list });
    const screen = await render(<InstitutionsPage />);
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('region', { name: 'Filters' }).getByRole('button', { name: 'Bank' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ kind: ['bank'] });
  });
});

describe('Banks & Brokers page Add', () => {
  it('opens with Kind Bank chosen and no code; Broker shows a required Ticker Symbol; Save sends the name, code, and kind', async () => {
    const create = vi.fn<Api['institutions']['create']>(() =>
      Promise.resolve({ ok: true as const, data: institution(4, 'Wise', 'bank') }),
    );
    installApi({ list: listStub(rows), create });
    const screen = await render(<InstitutionsPage />);

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Institution' });
    const kind = dialog.getByRole('group', { name: 'Kind' });
    expect(
      kind
        .getByRole('radio')
        .elements()
        .map((item) => item.textContent),
    ).toEqual(['Bank', 'Broker', 'Crypto Exchange']);
    await expect.element(dialog.getByText('Kind *')).toBeVisible();
    await expect.element(kind.getByRole('radio', { name: 'Bank' })).toBeChecked();
    await expect.element(dialog.getByRole('textbox', { name: 'Ticker Symbol *' })).not.toBeInTheDocument();
    await kind.getByRole('radio', { name: 'Broker' }).click();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Freedom Finance');
    await dialog.getByRole('textbox', { name: 'Ticker Symbol *' }).fill('ffin');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ kind: 'broker', name: 'Freedom Finance', code: 'ffin' });
  });

  it('a crypto exchange is added without a code, and the Kind filter offers it', async () => {
    const create = vi.fn<Api['institutions']['create']>(() =>
      Promise.resolve({ ok: true as const, data: institution(4, 'Binance', 'exchange') }),
    );
    const list = listStub([...rows, institution(4, 'Binance', 'exchange')]);
    installApi({ list, create });
    const screen = await render(<InstitutionsPage />);
    const table = screen.getByRole('table', { name: 'Banks & Brokers' });
    await expect.element(table.getByText('Crypto Exchange')).toBeVisible();

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Institution' });
    await dialog.getByRole('radio', { name: 'Crypto Exchange' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Ticker Symbol *' })).not.toBeInTheDocument();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Binance');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ kind: 'exchange', name: 'Binance', code: '' });

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('region', { name: 'Filters' }).getByRole('button', { name: 'Crypto Exchange' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ kind: ['exchange'] });
  });

  it('the import wizard names the code Ticker Symbol and maps it from a Code or Ticker Symbol column', async () => {
    for (const header of ['Code', 'Ticker Symbol']) {
      installApi({ list: listStub(rows) });
      const screen = await render(<InstitutionsPage />);
      await screen.getByRole('button', { name: 'Import CSV' }).click();
      const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
      const text = `Kind,Name,${header}\nBroker,Freedom Finance,FFIN\n`;
      await userEvent.upload(
        wizard.getByLabelText('CSV file'),
        new File([text], 'institutions.csv', { type: 'text/csv' }),
      );

      await expect
        .element(wizard.getByRole('combobox', { name: 'Column for Ticker Symbol' }))
        .toHaveTextContent(header);
      await screen.unmount();
    }
  });

  it('a click on a row opens Institution Details, which links to Accounts of the institution and to Dividends of the broker', async () => {
    // Wide enough for the 400px panel to leave the table in reach, as the app window does.
    await page.viewport(1280, 800);
    const relations = vi.fn(() =>
      Promise.resolve([
        { table: 'accounts', count: 2, currencies: [] },
        { table: 'dividends', count: 5, currencies: ['USD'] },
      ]),
    );
    installApi({ list: listStub(rows), relations });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <InstitutionsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Banks & Brokers' }).getByText('Interactive Brokers').click();
    const panel = screen.getByRole('complementary', { name: 'Institution Details' });
    await expect.element(panel.getByRole('button', { name: '2 accounts' })).toBeVisible();
    // Kind is the badge of the table: the icon and the name.
    const kind = panel.getByText('Kind', { exact: true }).element().nextElementSibling!;
    expect([kind.textContent, Boolean(kind.querySelector('[data-badge] svg'))]).toEqual(['Broker', true]);
    // The code of a broker is its Ticker Symbol; a bank has no code to show.
    const terms = () =>
      [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    expect(terms()).toEqual([
      ['Kind', 'Broker'],
      ['Name', 'Interactive Brokers'],
      ['Ticker Symbol', 'IBKR'],
    ]);
    await screen.getByRole('table', { name: 'Banks & Brokers' }).getByText('Monobank').click();
    await expect.element(panel.getByText('Bank', { exact: true })).toBeVisible();
    expect(terms()).toEqual([
      ['Kind', 'Bank'],
      ['Name', 'Monobank'],
    ]);
    await screen.getByRole('table', { name: 'Banks & Brokers' }).getByText('Interactive Brokers').click();
    await expect.element(panel.getByText('IBKR')).toBeVisible();
    await panel.getByRole('button', { name: '2 accounts' }).click();
    await panel.getByRole('button', { name: '5 dividends (USD)' }).click();
    expect(open.mock.calls).toEqual([
      [{ page: 'data/accounts', filters: { institution_id: ['1'] } }],
      [{ page: 'data/dividends', filters: { broker_id: ['1'] } }],
    ]);
    await page.viewport(414, 896);
  });

  it('Institution Details link to Investments of the broker', async () => {
    await page.viewport(1280, 800);
    const relations = vi.fn(() => Promise.resolve([{ table: 'investments', count: 7, currencies: ['USD'] }]));
    installApi({ list: listStub(rows), relations });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <InstitutionsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Banks & Brokers' }).getByText('Interactive Brokers').click();
    const panel = screen.getByRole('complementary', { name: 'Institution Details' });
    await panel.getByRole('button', { name: '7 investments (USD)' }).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/investments', filters: { broker_id: ['1'] } }]]);
    await page.viewport(414, 896);
  });

  it('Institution Details link to Commissions of the institution', async () => {
    await page.viewport(1280, 800);
    const relations = vi.fn(() => Promise.resolve([{ table: 'commissions', count: 3, currencies: ['EUR', 'USD'] }]));
    installApi({ list: listStub(rows), relations });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <InstitutionsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Banks & Brokers' }).getByText('Interactive Brokers').click();
    const panel = screen.getByRole('complementary', { name: 'Institution Details' });
    await panel.getByRole('button', { name: '3 commissions (EUR, USD)' }).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/commissions', filters: { institution_id: ['1'] } }]]);
    await page.viewport(414, 896);
  });
});
