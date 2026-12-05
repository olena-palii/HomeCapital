import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { CryptoCurrencyListRow } from '@services';
import { CryptoCurrenciesPage } from '../../../src/pages/CryptoCurrenciesPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';

/** A listed crypto currency. */
const crypto = (
  id: number,
  code: string,
  name: string | null,
  quantity = 0,
  cryptoInvestments = 0,
): CryptoCurrencyListRow => ({
  id,
  code,
  name,
  quantity,
  crypto_investments: cryptoInvestments,
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
});

/** A `cryptoCurrencies.list` that answers with these rows and records every request. */
const listStub = (items: CryptoCurrencyListRow[]) =>
  vi.fn<Api['cryptoCurrencies']['list']>(() =>
    Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }),
  );

const rows = [
  crypto(1, 'BTC', 'Bitcoin', 0.00012345, 3),
  crypto(2, 'ETH', 'Ethereum'),
  crypto(3, 'USDT', 'Tether', 1250.5, 12),
];

const installApi = (methods: Partial<Api['cryptoCurrencies']>) => installFakeApi({ cryptoCurrencies: { ...methods } });

describe('Crypto Currencies page', () => {
  it('asks for the quantities at the end of the year of the header, and of every year for All', async () => {
    const list = listStub(rows);
    installApi({ list });
    const scope = { currency: 'EUR', currencySymbol: '€', converted: true };

    const screen = await render(<CryptoCurrenciesPage scope={{ ...scope, year: 2025 }} />);
    await expect.element(screen.getByText('Bitcoin')).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ year: 2025 });

    await screen.rerender(<CryptoCurrenciesPage scope={{ ...scope, year: 'all' }} />);
    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('year');
  });

  it('shows the title and the columns Code, Name, Quantity, the quantity with 2 to 8 decimals', async () => {
    const list = listStub(rows);
    installApi({ list });

    const screen = await render(<CryptoCurrenciesPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Crypto Currencies');
    const table = screen.getByRole('table', { name: 'Crypto Currencies' });
    await expect.element(table.getByText('Bitcoin')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Code', 'Name', 'Quantity']);
    const cells = table
      .getByRole('row')
      .elements()
      .slice(1)
      // Without the cell of the checkbox that selects the row.
      .map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent).filter((text) => text !== ''));
    expect(cells).toEqual([
      ['BTC', 'Bitcoin', '0.00012345'],
      ['ETH', 'Ethereum', '0.00'],
      ['USDT', 'Tether', '1,250.50'],
    ]);
    expect(list.mock.calls[0]?.[0]).toMatchObject({ sortBy: 'code', sortOrder: 'asc' });
    // The crypto currencies are changed one by one.
    await expect.element(screen.getByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });

  it('Add sends the code and the name, and the name may be left empty', async () => {
    const create = vi.fn<Api['cryptoCurrencies']['create']>(() =>
      Promise.resolve({ ok: true as const, data: crypto(4, 'SOL', 'Solana') }),
    );
    installApi({ list: listStub(rows), create });
    const screen = await render(<CryptoCurrenciesPage />);

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Crypto Currency' });
    await dialog.getByRole('textbox', { name: 'Code *' }).fill('sol');
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Solana');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ code: 'sol', name: 'Solana' });

    await screen.getByRole('button', { name: 'Add' }).click();
    const second = screen.getByRole('dialog', { name: 'Add Crypto Currency' });
    await second.getByRole('textbox', { name: 'Code *' }).fill('pepe');
    await second.getByRole('button', { name: 'Save' }).click();
    await expect.element(second).not.toBeInTheDocument();
    expect(create).toHaveBeenLastCalledWith({ code: 'pepe', name: null });
  });

  it('Edit shows the code disabled for a crypto currency with crypto investments, and sends the name', async () => {
    await page.viewport(1280, 800);
    const update = vi.fn<Api['cryptoCurrencies']['update']>(() =>
      Promise.resolve({ ok: true as const, data: crypto(3, 'USDT', 'Tether USD', 1250.5) }),
    );
    installApi({ list: listStub(rows), update, relations: () => Promise.resolve([]) });
    const screen = await render(<CryptoCurrenciesPage />);
    const table = screen.getByRole('table', { name: 'Crypto Currencies' });

    await table.getByText('Tether').click();
    await screen
      .getByRole('complementary', { name: 'Crypto Currency Details' })
      .getByRole('button', { name: 'Edit' })
      .click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Crypto Currency' });
    await expect.element(dialog.getByRole('textbox', { name: 'Code *' })).toBeDisabled();
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Tether USD');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(3, { code: 'USDT', name: 'Tether USD' });

    // A crypto currency without crypto investments takes another code.
    await table.getByText('Ethereum').click();
    await screen
      .getByRole('complementary', { name: 'Crypto Currency Details' })
      .getByRole('button', { name: 'Edit' })
      .click();
    await expect
      .element(screen.getByRole('dialog', { name: 'Edit Crypto Currency' }).getByRole('textbox', { name: 'Code *' }))
      .toBeEnabled();
    await page.viewport(414, 896);
  });

  it('the details show the quantity and link to the crypto investments of the crypto currency', async () => {
    await page.viewport(1280, 800);
    const relations = vi.fn(() => Promise.resolve([{ table: 'crypto_investments', count: 12, currencies: [] }]));
    installApi({ list: listStub(rows), relations });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <CryptoCurrenciesPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Crypto Currencies' }).getByText('Tether').click();
    const panel = screen.getByRole('complementary', { name: 'Crypto Currency Details' });
    await expect.element(panel.getByRole('button', { name: '12 crypto investments' })).toBeVisible();
    const terms = [...panel.element().querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]);
    expect(terms).toEqual([
      ['Code', 'USDT'],
      ['Name', 'Tether'],
      ['Quantity', '1,250.50'],
    ]);
    await panel.getByRole('button', { name: '12 crypto investments' }).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/crypto-investments', filters: { asset: ['USDT'] } }]]);
    await page.viewport(414, 896);
  });
});
