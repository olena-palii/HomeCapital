import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Api } from '@ipc/contract';
import type { InstitutionDto } from '@services';
import { InstitutionsPage } from '../../../src/pages/InstitutionsPage';
import { installFakeApi } from '../fake-api';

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
  it('shows the title "Banks & Brokers" and the columns Kind (icon), Name, Code, without Cash', async () => {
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
    expect(
      table
        .getByRole('img')
        .elements()
        .map((icon) => icon.getAttribute('aria-label')),
    ).toEqual(['Broker', 'Bank', 'Broker']);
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
  it('opens with Kind Bank chosen and no code; Broker shows a required Ticker Code; Save sends the name, code, and kind', async () => {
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
    ).toEqual(['Bank', 'Broker']);
    await expect.element(dialog.getByText('Kind *')).toBeVisible();
    await expect.element(kind.getByRole('radio', { name: 'Bank' })).toBeChecked();
    await expect.element(dialog.getByRole('textbox', { name: 'Ticker Code *' })).not.toBeInTheDocument();
    await kind.getByRole('radio', { name: 'Broker' }).click();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Freedom Finance');
    await dialog.getByRole('textbox', { name: 'Ticker Code *' }).fill('ffin');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ kind: 'broker', name: 'Freedom Finance', code: 'ffin' });
  });
});
