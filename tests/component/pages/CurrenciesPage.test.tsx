import { tokenColor } from '../token-color';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { CurrencyDto, SyncStatus } from '@services';
import { CurrenciesPage } from '../../../src/pages/CurrenciesPage';
import { installFakeApi } from '../fake-api';
import { shownTooltip } from '../tooltip';
import { shown } from '../wait';

/** A stored currency; a `priority` makes it default. */
const currency = (id: number, code: string, priority: number | null = null): CurrencyDto => ({
  id,
  code,
  name: `${code} name`,
  symbol: code.charAt(0),
  default: priority !== null,
  priority,
  created_at: 0,
  updated_at: 0,
  origin: 'preloaded',
});

type ListOptions = Parameters<Api['currencies']['list']>[0];

/** A `currencies.list` that answers with these rows, echoes the page asked for, and records every request. */
const listStub = (items: CurrencyDto[], defaultCount = items.filter((c) => c.default).length) =>
  vi.fn((options?: ListOptions) =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: options?.page ?? 1,
      size: options?.size ?? 10,
      defaultCount,
    }),
  );

describe('Currencies page', () => {
  it('shows the title and the rows currencies.list returns, in its order', async () => {
    const rows = [currency(1, 'EUR', 1), currency(2, 'USD', 2), currency(3, 'GBP')];
    installFakeApi({ currencies: { list: listStub(rows) } });

    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Currencies');
    const table = screen.getByRole('table', { name: 'Currencies' });
    await expect.element(table.getByText('GBP', { exact: true })).toBeVisible();
    const rowTexts = table
      .getByRole('row')
      .elements()
      .slice(1)
      .map((row) => row.textContent ?? '');
    expect(rowTexts).toHaveLength(3);
    ['EUR', 'USD', 'GBP'].forEach((code, index) => expect(rowTexts[index]).toContain(code));
  });

  it('shows Default, Order, Code, Name, Symbol, and Status, none sortable, with no checkbox or edit column', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]) } });

    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    const table = screen.getByRole('table', { name: 'Currencies' });
    await expect.element(table.getByText('GBP', { exact: true })).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual(['Default', 'Order', 'Code', 'Name', 'Symbol', 'Status']);
    expect(table.getByRole('columnheader').getByRole('button').elements()).toHaveLength(0);
    expect(table.getByRole('checkbox').elements()).toHaveLength(0);
    expect(table.getByRole('button', { name: 'Edit' }).elements()).toHaveLength(0);
  });

  it('the Name column keeps its width of 240px whether the names are short or long', async () => {
    const list = vi.fn((options?: ListOptions) =>
      Promise.resolve({
        items: options?.search
          ? [{ ...currency(9, 'JPY'), name: 'Yen' }]
          : [{ ...currency(1, 'MXV', 1), name: 'Mexican Unidad de Inversion (UDI)' }],
        total: 1,
        totalPages: 1,
        page: 1,
        size: 100,
        defaultCount: 1,
      }),
    );
    installFakeApi({ currencies: { list } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const table = screen.getByRole('table', { name: 'Currencies' });
    const nameWidth = () => table.getByRole('columnheader', { name: 'Name' }).element().getBoundingClientRect().width;
    await expect.element(table.getByText('MXV', { exact: true })).toBeVisible();
    const before = nameWidth();

    await screen.getByRole('textbox', { name: 'Search' }).fill('jp');
    await expect.element(await shown(table.getByText('Yen'))).toBeVisible();

    expect([before, nameWidth()]).toEqual([240, 240]);
  });

  it('the Order column keeps its width when no default currency is shown', async () => {
    const list = vi.fn((options?: ListOptions) =>
      Promise.resolve({
        items: options?.search ? [currency(9, 'JPY')] : [currency(1, 'EUR', 1), currency(2, 'USD', 2)],
        total: options?.search ? 1 : 2,
        totalPages: 1,
        page: 1,
        size: 100,
        defaultCount: 2,
      }),
    );
    installFakeApi({ currencies: { list } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const table = screen.getByRole('table', { name: 'Currencies' });
    const orderWidth = () => table.getByRole('columnheader', { name: 'Order' }).element().getBoundingClientRect().width;
    await expect.element(table.getByText('EUR', { exact: true })).toBeVisible();
    const before = orderWidth();

    await screen.getByRole('textbox', { name: 'Search' }).fill('j');
    await expect.element(await shown(table.getByText('JPY', { exact: true }))).toBeVisible();

    expect(orderWidth()).toBe(before);
  });

  it('asks for the first 10 currencies in the backend order, with no sort and no filters', async () => {
    const list = listStub([currency(1, 'EUR', 1)]);
    installFakeApi({ currencies: { list } });

    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    await expect
      .element(screen.getByRole('table', { name: 'Currencies' }).getByText('EUR', { exact: true }))
      .toBeVisible();
    expect(list.mock.calls[0][0]).toEqual({ search: '', page: 1, size: 10 });
  });

  it('shows a checked switch and the order buttons for a default currency, an unchecked switch alone for another', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]) } });

    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    const table = screen.getByRole('table', { name: 'Currencies' });
    const [eur, gbp] = [table.getByRole('row').nth(1), table.getByRole('row').nth(2)];
    await expect
      .element(eur.getByRole('switch', { name: 'Remove from default currencies' }))
      .toHaveAttribute('aria-checked', 'true');
    await expect.element(eur.getByRole('button', { name: 'Move up' })).toBeVisible();
    await expect.element(eur.getByRole('button', { name: 'Move down' })).toBeVisible();
    await expect
      .element(gbp.getByRole('switch', { name: 'Add to default currencies' }))
      .toHaveAttribute('aria-checked', 'false');
    expect(gbp.getByRole('button', { name: /Move/ }).elements()).toHaveLength(0);
  });

  it('disables Move up for the first default currency and Move down for the last one, by defaultCount', async () => {
    // Only USD and CZK are shown, as after a search; CZK is the last of three defaults.
    installFakeApi({ currencies: { list: listStub([currency(2, 'USD', 2), currency(4, 'CZK', 3)], 3) } });

    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    const table = screen.getByRole('table', { name: 'Currencies' });
    const [usd, czk] = [table.getByRole('row').nth(1), table.getByRole('row').nth(2)];
    await expect.element(czk.getByRole('button', { name: 'Move down' })).toBeDisabled();
    await expect.element(czk.getByRole('button', { name: 'Move up' })).toBeEnabled();
    await expect.element(usd.getByRole('button', { name: 'Move down' })).toBeEnabled();
    await expect.element(usd.getByRole('button', { name: 'Move up' })).toBeEnabled();
  });

  it('disables Move up for the currency with priority 1', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2)]) } });

    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    const eur = screen.getByRole('table', { name: 'Currencies' }).getByRole('row').nth(1);
    await expect.element(eur.getByRole('button', { name: 'Move up' })).toBeDisabled();
    await expect.element(eur.getByRole('button', { name: 'Move down' })).toBeEnabled();
  });

  it('disables the switch of the only default currency and explains why in its tooltip', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]) } });

    const screen = await render(
      <div className="p-16">
        <CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />
      </div>,
    );

    const table = screen.getByRole('table', { name: 'Currencies' });
    const only = table.getByRole('switch', { name: 'Remove from default currencies' });
    await expect.element(only).toBeDisabled();
    await expect.element(table.getByRole('switch', { name: 'Add to default currencies' })).toBeEnabled();
    await userEvent.hover(only.element().parentElement!);
    await expect.element(await shownTooltip(screen)).toHaveTextContent('At least one default currency is required');
  });

  it('searches for the typed text from page 1', async () => {
    const list = listStub([currency(1, 'EUR', 1)]);
    installFakeApi({ currencies: { list } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    await expect
      .element(screen.getByRole('table', { name: 'Currencies' }).getByText('EUR', { exact: true }))
      .toBeVisible();

    await screen.getByRole('textbox', { name: 'Search' }).fill('pound');

    await expect.poll(() => list.mock.lastCall?.[0]).toEqual({ search: 'pound', page: 1, size: 10 });
  });

  it('hides a column unticked in the Columns dropdown', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const table = screen.getByRole('table', { name: 'Currencies' });
    await expect.element(table.getByText('EUR', { exact: true })).toBeVisible();

    await screen.getByRole('button', { name: 'All columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Symbol' }).click();
    await userEvent.keyboard('{Escape}');

    await expect
      .element(table.getByRole('columnheader', { name: 'Symbol', includeHidden: true }))
      .not.toBeInTheDocument();
  });

  it('asks for page 2 on Next', async () => {
    const list = vi.fn((options?: ListOptions) =>
      Promise.resolve({
        items: [currency(1, 'EUR', 1)],
        total: 250,
        totalPages: 25,
        page: options?.page ?? 1,
        size: 10,
        defaultCount: 1,
      }),
    );
    installFakeApi({ currencies: { list } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    await expect.element(screen.getByText('1-10 of 250')).toBeVisible();

    await screen.getByRole('button', { name: 'Next page' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toEqual({ search: '', page: 2, size: 10 });
  });
});

describe('Currencies page changes', () => {
  it('Move up calls currencies.moveUp with the id of the row, then loads the table again', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2)]);
    const moveUp = vi.fn(() => Promise.resolve({ ok: true as const }));
    installFakeApi({ currencies: { list, moveUp } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const usd = screen.getByRole('table', { name: 'Currencies' }).getByRole('row').nth(2);

    await usd.getByRole('button', { name: 'Move up' }).click();

    expect(moveUp).toHaveBeenCalledWith(2);
    await expect.poll(() => list.mock.calls.length).toBe(2);
  });

  it('Move down calls currencies.moveDown with the id of the row, then loads the table again', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2)]);
    const moveDown = vi.fn(() => Promise.resolve({ ok: true as const }));
    installFakeApi({ currencies: { list, moveDown } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const eur = screen.getByRole('table', { name: 'Currencies' }).getByRole('row').nth(1);

    await eur.getByRole('button', { name: 'Move down' }).click();

    expect(moveDown).toHaveBeenCalledWith(1);
    await expect.poll(() => list.mock.calls.length).toBe(2);
  });

  it('switching off a default currency calls currencies.unfavorite at once, without a dialog, then loads the table again', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2)]);
    const unfavorite = vi.fn(() => Promise.resolve({ ok: true as const }));
    installFakeApi({ currencies: { list, unfavorite } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const usd = screen.getByRole('table', { name: 'Currencies' }).getByRole('row').nth(2);

    await usd.getByRole('switch', { name: 'Remove from default currencies' }).click();

    expect(unfavorite).toHaveBeenCalledWith(2);
    expect(screen.getByRole('dialog').elements()).toHaveLength(0);
    await expect.poll(() => list.mock.calls.length).toBe(2);
  });

  it('a change that answers within 300 ms never dims the switch and order buttons', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2), currency(3, 'GBP')]);
    const moveUp = vi.fn(() => new Promise<{ ok: true }>((resolve) => setTimeout(() => resolve({ ok: true }), 150)));
    installFakeApi({ currencies: { list, moveUp } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const table = screen.getByRole('table', { name: 'Currencies' });
    const controls = () => [
      ...table.getByRole('switch', { name: /default currencies/ }).elements(),
      ...table.getByRole('button', { name: /Move/ }).elements(),
    ];
    await expect.element(table.getByText('GBP', { exact: true })).toBeVisible();
    // Disabled before any change: Move up of the first, Move down of the last default currency.
    const disabledAtRest = controls().filter((button) => (button as HTMLButtonElement).disabled).length;
    const counts: number[] = [];
    const observer = new MutationObserver(() =>
      counts.push(controls().filter((button) => (button as HTMLButtonElement).disabled).length),
    );
    observer.observe(table.element(), { subtree: true, attributes: true, attributeFilter: ['disabled'] });

    await table.getByRole('row').nth(2).getByRole('button', { name: 'Move up' }).click();
    await expect.poll(() => list.mock.calls.length).toBe(2);
    await new Promise((resolve) => setTimeout(resolve, 400));
    observer.disconnect();

    expect(counts.filter((count) => count > disabledAtRest)).toEqual([]);
  });

  it('while a change runs another click does nothing, every switch and order button is disabled after 300 ms, and no row moves early', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2), currency(3, 'GBP')]);
    let answer: (status: { ok: true }) => void = () => {};
    const moveUp = vi.fn(() => new Promise<{ ok: true }>((resolve) => (answer = resolve)));
    const moveDown = vi.fn(() => Promise.resolve({ ok: true as const }));
    installFakeApi({ currencies: { list, moveUp, moveDown } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const table = screen.getByRole('table', { name: 'Currencies' });
    const usd = table.getByRole('row').nth(2);

    await usd.getByRole('button', { name: 'Move up' }).click();
    await table.getByRole('row').nth(1).getByRole('button', { name: 'Move down' }).click();
    expect(moveDown).not.toHaveBeenCalled();

    const controls = () => [
      ...table.getByRole('switch', { name: /default currencies/ }).elements(),
      ...table.getByRole('button', { name: /Move/ }).elements(),
    ];
    await expect.poll(() => controls().every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    expect(controls()).toHaveLength(7);
    expect(list).toHaveBeenCalledTimes(1);
    expect(table.getByRole('row').nth(2).element().textContent).toContain('USD');

    answer({ ok: true });
    await expect.element(table.getByRole('switch', { name: 'Add to default currencies' })).toBeEnabled();
  });

  it('shows the issues of a refused change in "Could not Update Currencies", one per line, and loads the table again', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2)]);
    const moveUp = vi.fn(() =>
      Promise.resolve({ ok: false as const, issues: [{ message: 'First issue' }, { message: 'Second issue' }] }),
    );
    installFakeApi({ currencies: { list, moveUp } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    await screen
      .getByRole('table', { name: 'Currencies' })
      .getByRole('row')
      .nth(2)
      .getByRole('button', { name: 'Move up' })
      .click();

    const dialog = screen.getByRole('dialog', { name: 'Could not Update Currencies' });
    await expect.element(dialog.getByText(/First issue/)).toBeVisible();
    expect(dialog.element().textContent).toContain('First issue\nSecond issue');
    await expect.poll(() => list.mock.calls.length).toBe(2);

    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it('shows the message of a change that rejects in "Could not Update Currencies"', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2)]);
    const moveUp = vi.fn(() => Promise.reject(new Error('Database is locked')));
    installFakeApi({ currencies: { list, moveUp } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    await screen
      .getByRole('table', { name: 'Currencies' })
      .getByRole('row')
      .nth(2)
      .getByRole('button', { name: 'Move up' })
      .click();

    const dialog = screen.getByRole('dialog', { name: 'Could not Update Currencies' });
    await expect.element(dialog.getByText('Database is locked')).toBeVisible();
  });
});

describe('Add to Default Currencies', () => {
  it('opens from an unchecked switch with the text naming the code; Cancel closes it without favorite', async () => {
    const favorite = vi.fn(() => Promise.resolve({ ok: true as const }));
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]), favorite } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    await screen.getByRole('switch', { name: 'Add to default currencies' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add to Default Currencies' });
    await expect
      .element(dialog.getByRole('paragraph'))
      .toHaveTextContent(
        'GBP will be added to the currency selector. Its exchange rate history will be downloaded in the background, which can take some time. Until it finishes, some amounts may not be converted to GBP.',
      );
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(favorite).not.toHaveBeenCalled();
  });

  it('Add calls currencies.favorite with the id of the row, closes the dialog, and loads the table again', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]);
    const favorite = vi.fn(() => Promise.resolve({ ok: true as const }));
    installFakeApi({ currencies: { list, favorite } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    await screen.getByRole('switch', { name: 'Add to default currencies' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add to Default Currencies' });
    await dialog.getByRole('button', { name: 'Add' }).click();

    expect(favorite).toHaveBeenCalledWith(3);
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.poll(() => list.mock.calls.length).toBe(2);
  });

  it('after Add the search is cleared and the table loads again from page 1, showing the new default currency', async () => {
    const list = listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]);
    const favorite = vi.fn(() => Promise.resolve({ ok: true as const }));
    installFakeApi({ currencies: { list, favorite } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    const search = screen.getByRole('textbox', { name: 'Search' });
    await search.fill('pound');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'pound' });
    const before = list.mock.calls.length;

    await screen.getByRole('switch', { name: 'Add to default currencies' }).click();
    await screen
      .getByRole('dialog', { name: 'Add to Default Currencies' })
      .getByRole('button', { name: 'Add' })
      .click();

    await expect.element(search).toHaveValue('');
    await expect.poll(() => list.mock.lastCall?.[0]).toEqual({ search: '', page: 1, size: 10 });
    expect(list.mock.calls.length).toBeGreaterThan(before);
  });

  it('while favorite runs, Add and Cancel are disabled and Esc does not close the dialog', async () => {
    let answer: (status: { ok: true }) => void = () => {};
    const favorite = vi.fn(() => new Promise<{ ok: true }>((resolve) => (answer = resolve)));
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]), favorite } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    await screen.getByRole('switch', { name: 'Add to default currencies' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add to Default Currencies' });
    await dialog.getByRole('button', { name: 'Add' }).click();

    await expect.element(dialog.getByRole('button', { name: 'Add' })).toBeDisabled();
    await expect.element(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog).toBeInTheDocument();

    answer({ ok: true });
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it('when favorite fails, the dialog closes and "Could not Update Currencies" shows the message', async () => {
    const favorite = vi.fn(() => Promise.resolve({ ok: false as const, issues: [{ message: 'Currency not found' }] }));
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]), favorite } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);

    await screen.getByRole('switch', { name: 'Add to default currencies' }).click();
    await screen
      .getByRole('dialog', { name: 'Add to Default Currencies' })
      .getByRole('button', { name: 'Add' })
      .click();

    await expect.element(screen.getByRole('dialog', { name: 'Add to Default Currencies' })).not.toBeInTheDocument();
    const failed = screen.getByRole('dialog', { name: 'Could not Update Currencies' });
    await expect.element(failed.getByText('Currency not found')).toBeVisible();
  });
});

type SyncEntry = SyncStatus['currencies'][number];

/** A sync status of these entries; nothing syncs unless an entry says so. */
const syncOf = (...entries: (Pick<SyncEntry, 'code' | 'status'> & Partial<SyncEntry>)[]): SyncStatus => ({
  syncing: entries.some((entry) => entry.syncing),
  currencies: entries.map((entry) => ({ syncing: false, ...entry })),
});

/** The cells of the row of this code. */
const cellsOf = (screen: Awaited<ReturnType<typeof render>>, code: string) =>
  screen.getByRole('row').filter({ hasText: code }).getByRole('cell');

describe('Currencies status', () => {
  it('shows a dot + "Synced" status in the last column, Status, for a synced currency', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });

    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );

    const table = screen.getByRole('table', { name: 'Currencies' });
    await expect.element(table.getByText('EUR', { exact: true })).toBeVisible();
    const headers = table.getByRole('columnheader').elements();
    expect(headers.slice(-1)[0]?.textContent).toBe('Status');
    const cells = cellsOf(screen, 'EUR').elements();
    expect(cells[headers.length - 1].textContent).toBe('Synced');
    const dot = cells[headers.length - 1].querySelector('span > span > span')!;
    expect(getComputedStyle(dot).backgroundColor).toBe(tokenColor('success'));
  });

  it('shows "Outdated" and "Missing" dot statuses in the colors of their statuses', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2)]) } });

    const screen = await render(
      <CurrenciesPage
        sync={syncOf({ code: 'EUR', status: 'outdated' }, { code: 'USD', status: 'missing' })}
        onDefaultsChanged={() => {}}
      />,
    );

    const dotColor = (label: string) =>
      getComputedStyle(screen.getByText(label, { exact: true }).element().querySelector(':scope > span > span')!)
        .backgroundColor;
    await expect.element(screen.getByText('Missing', { exact: true })).toBeVisible();
    expect([dotColor('Outdated'), dotColor('Missing')]).toEqual(['rgb(229, 163, 0)', tokenColor('danger')]);
  });

  it('the tooltip of each status has its lines of 5.3', async () => {
    installFakeApi({
      currencies: { list: listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2), currency(3, 'GBP')]) },
    });
    const screen = await render(
      <div className="p-16">
        <CurrenciesPage
          sync={syncOf(
            { code: 'EUR', status: 'synced' },
            { code: 'USD', status: 'outdated' },
            { code: 'GBP', status: 'missing' },
          )}
          onDefaultsChanged={() => {}}
        />
      </div>,
    );
    const lines = async (label: string) => {
      await screen.getByText(label, { exact: true }).hover();
      return expect.poll(() =>
        screen
          .getByRole('tooltip')
          .elements()
          .map((tooltip) => (tooltip as HTMLElement).innerText.split('\n')),
      );
    };

    await (await lines('Synced')).toEqual([['All rates are up to date.']]);
    await (
      await lines('Outdated')
    ).toEqual([['Some rates are not up to date.', 'Older rates are used for conversion.']]);
    await (await lines('Missing')).toEqual([['At least one currency pair has no rates and cannot be converted.']]);
  });

  it('the Status cell is empty for status null, for a code not in the sync status, and while it is not known', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP'), currency(4, 'JPY')]) } });
    const status = (screen: Awaited<ReturnType<typeof render>>, code: string) =>
      cellsOf(screen, code).elements().slice(-1)[0]?.textContent;

    const screen = await render(
      <CurrenciesPage
        sync={syncOf({ code: 'EUR', status: 'synced' }, { code: 'GBP', status: null })}
        onDefaultsChanged={() => {}}
      />,
    );
    await expect.element(screen.getByText('Synced', { exact: true })).toBeVisible();
    expect([status(screen, 'GBP'), status(screen, 'JPY')]).toEqual(['', '']);

    await screen.rerender(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    await expect.element(screen.getByText('Synced', { exact: true })).not.toBeInTheDocument();
    expect(['EUR', 'GBP', 'JPY'].map((code) => status(screen, code))).toEqual(['', '', '']);
  });

  it('a syncing currency shows a turning "Syncing..." indicator with its tooltip in text-muted', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });
    const screen = await render(
      <div className="p-16">
        <CurrenciesPage
          sync={syncOf({ code: 'EUR', status: 'outdated', syncing: true })}
          onDefaultsChanged={() => {}}
        />
      </div>,
    );

    const badge = screen.getByRole('table').getByText('Syncing...', { exact: true });
    await expect.element(badge).toBeVisible();
    const svg = badge.element().querySelector('svg')!;
    expect([getComputedStyle(badge.element()).color, getComputedStyle(svg).animationName]).toEqual([
      'rgb(100, 108, 120)',
      'spin',
    ]);
    expect(svg.classList).toContain('lucide-refresh-cw');
    await badge.hover();
    await expect.element(await shownTooltip(screen)).toHaveTextContent('Syncing exchange rates...');
  });

  it('the Status cell of a currency with status null stays empty while it syncs', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]) } });

    const screen = await render(
      <CurrenciesPage
        sync={syncOf({ code: 'EUR', status: 'synced' }, { code: 'GBP', status: null, syncing: true })}
        onDefaultsChanged={() => {}}
      />,
    );

    await expect.element(screen.getByText('Synced', { exact: true })).toBeVisible();
    expect(cellsOf(screen, 'GBP').elements().slice(-1)[0]?.textContent).toBe('');
  });

  it('a sync that ends at once still shows "Syncing..." for at least 400 ms, then the status', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });
    const syncing = syncOf({ code: 'EUR', status: 'missing', syncing: true });
    const start = performance.now();
    const screen = await render(<CurrenciesPage sync={syncing} onDefaultsChanged={() => {}} />);
    await expect.element(screen.getByRole('table').getByText('Syncing...', { exact: true })).toBeVisible();

    await screen.rerender(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );
    expect(screen.getByRole('table').getByText('Syncing...', { exact: true }).elements()).toHaveLength(1);
    await expect.element(await shown(screen.getByText('Synced', { exact: true }))).toBeVisible();

    expect(performance.now() - start).toBeGreaterThanOrEqual(400);
  });

  it('a new sync status changes the statuses without loading the table again', async () => {
    const list = listStub([currency(1, 'EUR', 1)]);
    installFakeApi({ currencies: { list } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'missing' })} onDefaultsChanged={() => {}} />,
    );
    await expect.element(screen.getByText('Missing', { exact: true })).toBeVisible();

    await screen.rerender(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );

    await expect.element(screen.getByText('Synced', { exact: true })).toBeVisible();
    expect(list).toHaveBeenCalledOnce();
  });

  it('the Status column keeps its width when the statuses change and when its cells are empty', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });
    const page = (sync: SyncStatus | undefined) => <CurrenciesPage sync={sync} onDefaultsChanged={() => {}} />;
    const screen = await render(page(syncOf({ code: 'EUR', status: 'outdated' })));
    const width = () => screen.getByRole('columnheader', { name: 'Status' }).element().getBoundingClientRect().width;
    await expect.element(screen.getByText('Outdated', { exact: true })).toBeVisible();
    const widths = [width()];

    for (const sync of [
      syncOf({ code: 'EUR', status: 'synced' }),
      syncOf({ code: 'EUR', status: 'missing' }),
      syncOf({ code: 'EUR', status: 'synced', syncing: true }),
      undefined,
    ]) {
      await screen.rerender(page(sync));
      await new Promise((resolve) => setTimeout(resolve, 450));
      widths.push(width());
    }

    expect(widths).toEqual(Array(5).fill(widths[0]));
  });

  it('the Columns dropdown hides the Status column with its badges', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );
    await expect.element(screen.getByText('Synced', { exact: true })).toBeVisible();

    await screen.getByRole('button', { name: 'All columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Status' }).click();
    await userEvent.keyboard('{Escape}');

    await expect.element(screen.getByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument();
    await expect.element(screen.getByText('Synced', { exact: true })).not.toBeInTheDocument();
  });
});

describe('Sync rates', () => {
  it('the title row shows the enabled success button "Sync rates" on the right, above the toolbar', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );

    const button = screen.getByRole('button', { name: 'Sync rates' });
    await expect.element(button).toBeEnabled();
    expect(getComputedStyle(button.element()).backgroundColor).toBe(tokenColor('success'));
    const title = screen.getByRole('heading', { level: 1 }).element().getBoundingClientRect();
    const search = screen.getByRole('textbox', { name: 'Search' }).element().getBoundingClientRect();
    const box = button.element().getBoundingClientRect();
    expect(box.left).toBeGreaterThan(title.right);
    expect(box.bottom).toBeLessThan(search.top);
  });

  it('a click calls rates.syncAll once and turns the button into a disabled turning "Syncing..." at once', async () => {
    const syncAll = vi.fn(() => new Promise<never>(() => {}));
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) }, rates: { syncAll } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'missing' })} onDefaultsChanged={() => {}} />,
    );

    await screen.getByRole('button', { name: 'Sync rates' }).click();

    const button = screen.getByRole('button', { name: 'Syncing...' });
    await expect.element(button).toBeDisabled();
    expect(getComputedStyle(button.element().querySelector('svg')!).animationName).toBe('spin');
    expect(syncAll).toHaveBeenCalledOnce();
  });

  it('stays "Syncing..." while sync.syncing is true after syncAll settles, and is "Sync rates" again when it is false', async () => {
    const syncAll = vi.fn(() => Promise.resolve({ ok: true as const, data: { inserted: 0, failed: [] } }));
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) }, rates: { syncAll } });
    const page = (sync: SyncStatus) => <CurrenciesPage sync={sync} onDefaultsChanged={() => {}} />;
    const screen = await render(page(syncOf({ code: 'EUR', status: 'missing' })));
    await screen.getByRole('button', { name: 'Sync rates' }).click();
    await screen.rerender(page(syncOf({ code: 'EUR', status: 'missing', syncing: true })));
    expect(syncAll).toHaveBeenCalledOnce();
    await new Promise((resolve) => setTimeout(resolve, 450));

    await expect.element(screen.getByRole('button', { name: 'Syncing...' })).toBeDisabled();

    await screen.rerender(page(syncOf({ code: 'EUR', status: 'synced' })));
    await expect.element(screen.getByRole('button', { name: 'Sync rates' })).toBeEnabled();
  });

  it('opened while a sync runs, the button is a disabled turning "Syncing..." from the start', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });

    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'missing', syncing: true })} onDefaultsChanged={() => {}} />,
    );

    const button = screen.getByRole('button', { name: 'Syncing...' });
    await expect.element(button).toBeDisabled();
    expect(getComputedStyle(button.element().querySelector('svg')!).animationName).toBe('spin');
  });

  it('a sync that ends at once still shows "Syncing..." on the button for at least 400 ms', async () => {
    const syncAll = vi.fn(() => Promise.resolve({ ok: true as const, data: { inserted: 0, failed: [] } }));
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) }, rates: { syncAll } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );

    const start = performance.now();
    await screen.getByRole('button', { name: 'Sync rates' }).click();
    await expect.element(screen.getByRole('button', { name: 'Syncing...' })).toBeVisible();
    await expect.element(await shown(screen.getByRole('button', { name: 'Sync rates' }))).toBeEnabled();

    expect(performance.now() - start).toBeGreaterThanOrEqual(400);
  });

  it('when syncAll returns failed pairs or rejects, no dialog opens and the button is "Sync rates" again', async () => {
    const syncAll = vi
      .fn<Api['rates']['syncAll']>()
      .mockResolvedValueOnce({
        ok: true,
        data: { inserted: 1, failed: [{ from: 'EUR', to: 'USD', message: 'Timeout' }] },
      })
      .mockRejectedValueOnce(new Error('Network is down'));
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) }, rates: { syncAll } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'missing' })} onDefaultsChanged={() => {}} />,
    );

    for (let click = 0; click < 2; click++) {
      await screen.getByRole('button', { name: 'Sync rates' }).click();
      await expect.element(await shown(screen.getByRole('button', { name: 'Sync rates' }))).toBeEnabled();
    }

    expect(syncAll).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('dialog').elements()).toHaveLength(0);
  });

  it('the page shows no refresh pill after data-changed, since it shows no converted amounts', async () => {
    const list = listStub([currency(1, 'EUR', 1)]);
    const api = installFakeApi({ currencies: { list } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );
    await expect.element(screen.getByText('Synced', { exact: true })).toBeVisible();

    api.emitDataChanged();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(screen.getByText('Exchange rates were updated').elements()).toHaveLength(0);
    expect(list).toHaveBeenCalledOnce();
  });

  it('the button keeps its width between "Sync rates" and "Syncing..."', async () => {
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) } });
    const page = (syncing: boolean) => (
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced', syncing })} onDefaultsChanged={() => {}} />
    );
    const screen = await render(page(false));
    const width = (name: string) => screen.getByRole('button', { name }).element().getBoundingClientRect().width;
    await expect.element(screen.getByRole('button', { name: 'Sync rates' })).toBeVisible();
    const idle = width('Sync rates');

    await screen.rerender(page(true));
    await expect.element(screen.getByRole('button', { name: 'Syncing...' })).toBeVisible();

    expect(width('Syncing...')).toBe(idle);
  });
});

describe('Currency Details', () => {
  type Summary = Awaited<ReturnType<Api['rates']['summary']>>;
  const summaryStub = (answer: Summary = { count: 4321, first: '2021-01-01', last: '2026-03-14' }) =>
    vi.fn<Api['rates']['summary']>(() => Promise.resolve(answer));
  /** The names and the values of the panel, a line each. */
  const lines = (panel: Element) =>
    [...panel.querySelectorAll('dt')].map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`);

  it('Currency Details open with the rates of the currency, and stay whole on it until the rates of the next currency load', async () => {
    const answers = new Map<string, (summary: Summary) => void>();
    const summary = vi.fn<Api['rates']['summary']>((code) => new Promise((resolve) => answers.set(code, resolve)));
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]) }, rates: { summary } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );

    await screen.getByRole('table', { name: 'Currencies' }).getByText('EUR name').click();
    const panel = screen.getByRole('complementary', { name: 'Currency Details' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.elements()).toHaveLength(0);
    answers.get('EUR')?.({ count: 4321, first: '2021-01-01', last: '2026-03-14' });
    await expect.element(panel.getByText('4,321')).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => answers.has('GBP')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.getByText('EUR name').elements()).toHaveLength(1);
    expect(panel.getByText('4,321').elements()).toHaveLength(1);
    answers.get('GBP')?.({ count: 12, first: '2025-01-01', last: '2026-03-14' });
    await expect.element(panel.getByText('12', { exact: true })).toBeVisible();
    expect(panel.getByText('GBP name').elements()).toHaveLength(1);
  });

  it('a click on a row opens Currency Details with the values of the currency and its rates, without Edit, Delete, and Related Records', async () => {
    const summary = summaryStub();
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]) }, rates: { summary } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );

    await screen.getByRole('table', { name: 'Currencies' }).getByText('EUR name').click();

    const panel = screen.getByRole('complementary', { name: 'Currency Details' });
    await expect.element(panel.getByText('4,321')).toBeVisible();
    expect(lines(panel.element())).toEqual([
      'Code: EUR',
      'Name: EUR name',
      'Symbol: E',
      'Default: Yes',
      'Status: Synced',
      'Rates: 4,321',
      'First Rate: 2021-01-01',
      'Last Rate: 2026-03-14',
    ]);
    expect(panel.getByRole('img', { name: 'Yes' }).elements()).toHaveLength(1);
    expect(summary.mock.calls).toEqual([['EUR']]);
    expect(
      panel
        .getByRole('button')
        .elements()
        .map((button) => button.textContent || button.ariaLabel),
    ).toEqual(['Close', 'Resync']);
    expect(panel.getByRole('region', { name: 'Related Records' }).elements()).toHaveLength(0);

    await panel.getByRole('button', { name: 'Close' }).click();
    await expect.element(panel).not.toBeInTheDocument();
  });

  it('a currency without a status has no Status row, and one without rates shows 0 and the empty value for both dates', async () => {
    installFakeApi({
      currencies: { list: listStub([currency(1, 'EUR', 1), currency(3, 'GBP')]) },
      rates: { summary: summaryStub({ count: 0, first: null, last: null }) },
    });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'GBP', status: null })} onDefaultsChanged={() => {}} />,
    );

    await screen.getByRole('table', { name: 'Currencies' }).getByText('GBP name').click();

    const panel = screen.getByRole('complementary', { name: 'Currency Details' });
    await expect.element(panel.getByText('First Rate')).toBeVisible();
    await vi.waitFor(() =>
      expect(lines(panel.element())).toEqual([
        'Code: GBP',
        'Name: GBP name',
        'Symbol: G',
        'Default: No',
        'Rates: 0',
        'First Rate: \u2014',
        'Last Rate: \u2014',
      ]),
    );
  });

  it('with the panel open, Down shows the next currency and Right the first currency of the next page', async () => {
    const pages = [[currency(1, 'EUR', 1), currency(2, 'USD', 2)], [currency(3, 'GBP')]];
    const list = vi.fn((options?: ListOptions) =>
      Promise.resolve({
        items: pages[(options?.page ?? 1) - 1],
        total: 12,
        totalPages: 2,
        page: options?.page ?? 1,
        size: 10,
        defaultCount: 2,
      }),
    );
    installFakeApi({ currencies: { list }, rates: { summary: summaryStub() } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    await screen.getByRole('table', { name: 'Currencies' }).getByText('EUR name').click();
    const panel = screen.getByRole('complementary', { name: 'Currency Details' });
    await expect.element(panel.getByText('EUR name')).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await expect.element(panel.getByText('USD name')).toBeVisible();
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(panel.getByText('GBP name')).toBeVisible();
  });

  it('Right keeps Currency Details whole on the currency before until the rates of the first of the next page load', async () => {
    const pages = [[currency(1, 'EUR', 1), currency(2, 'USD', 2)], [currency(3, 'GBP')]];
    const list = vi.fn((options?: ListOptions) =>
      Promise.resolve({
        items: pages[(options?.page ?? 1) - 1],
        total: 12,
        totalPages: 2,
        page: options?.page ?? 1,
        size: 10,
        defaultCount: 2,
      }),
    );
    let answer: (summary: Summary) => void = () => {};
    const summary = vi.fn<Api['rates']['summary']>((code) =>
      code === 'GBP'
        ? new Promise((resolve) => (answer = resolve))
        : Promise.resolve({ count: 4321, first: '2021-01-01', last: '2026-03-14' }),
    );
    installFakeApi({ currencies: { list }, rates: { summary } });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    await screen.getByRole('table', { name: 'Currencies' }).getByText('EUR name').click();
    const panel = screen.getByRole('complementary', { name: 'Currency Details' });
    await expect.element(panel.getByText('4,321')).toBeVisible();

    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => summary.mock.calls.some(([code]) => code === 'GBP')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.getByText('EUR name').elements()).toHaveLength(1);

    answer({ count: 12, first: '2025-01-01', last: '2026-03-14' });
    await expect.element(panel.getByText('GBP name')).toBeVisible();
  });

  it('a click on the switch or an order button of a row does not open the panel', async () => {
    const moveDown = vi.fn(() => Promise.resolve({ ok: true as const }));
    installFakeApi({
      currencies: { list: listStub([currency(1, 'EUR', 1), currency(2, 'USD', 2), currency(3, 'GBP')]), moveDown },
      rates: { summary: summaryStub() },
    });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    await expect.element(screen.getByText('GBP', { exact: true })).toBeVisible();

    await cellsOf(screen, 'EUR').getByRole('button', { name: 'Move down' }).click();
    await cellsOf(screen, 'GBP').getByRole('switch').click();

    await expect.element(screen.getByRole('dialog', { name: 'Add to Default Currencies' })).toBeVisible();
    expect(moveDown).toHaveBeenCalledOnce();
    expect(screen.getByRole('complementary', { name: 'Currency Details' }).elements()).toHaveLength(0);
  });

  it('the rate values load again when the sync status changes', async () => {
    const summary = summaryStub();
    summary.mockResolvedValueOnce({ count: 0, first: null, last: null });
    installFakeApi({ currencies: { list: listStub([currency(1, 'EUR', 1)]) }, rates: { summary } });
    const screen = await render(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'missing', syncing: true })} onDefaultsChanged={() => {}} />,
    );
    await screen.getByRole('table', { name: 'Currencies' }).getByText('EUR name').click();
    const panel = screen.getByRole('complementary', { name: 'Currency Details' });
    await vi.waitFor(() => expect(lines(panel.element())).toContain('Rates: 0'));

    await screen.rerender(
      <CurrenciesPage sync={syncOf({ code: 'EUR', status: 'synced' })} onDefaultsChanged={() => {}} />,
    );

    await expect.element(panel.getByText('4,321')).toBeVisible();
    expect(summary).toHaveBeenCalledTimes(2);
  });

  it('Resync opens Resync Rates with the text naming the code; confirming calls rates.resync with the code and closes the dialog', async () => {
    const resync = vi.fn<Api['rates']['resync']>(() => Promise.resolve({ ok: true as const }));
    installFakeApi({
      currencies: { list: listStub([currency(1, 'EUR', 1)]) },
      rates: { summary: summaryStub(), resync },
    });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    await screen.getByRole('table', { name: 'Currencies' }).getByText('EUR name').click();
    const panel = screen.getByRole('complementary', { name: 'Currency Details' });
    const button = panel.getByRole('button', { name: 'Resync' });
    expect(button.element().querySelector('.lucide-refresh-cw')).not.toBeNull();

    await button.click();
    const dialog = screen.getByRole('dialog', { name: 'Resync Rates' });
    await expect
      .element(dialog.getByText(/All stored exchange rates of/))
      .toHaveTextContent(
        'All stored exchange rates of EUR for all years will be deleted, including entered and imported ones, and downloaded again. Until the download ends, some amounts may not be converted. This action cannot be undone.',
      );
    expect(dialog.getByText('EUR', { exact: true }).element().tagName).toBe('STRONG');
    await dialog.getByRole('button', { name: 'Resync' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(resync.mock.calls).toEqual([['EUR']]);
    await expect.element(panel).toBeVisible();
  });

  it('a refused resync of a currency is shown in the dialog', async () => {
    const resync = vi.fn<Api['rates']['resync']>(() =>
      Promise.resolve({ ok: false as const, issues: [{ message: 'No network connection' }] }),
    );
    installFakeApi({
      currencies: { list: listStub([currency(1, 'EUR', 1)]) },
      rates: { summary: summaryStub(), resync },
    });
    const screen = await render(<CurrenciesPage sync={undefined} onDefaultsChanged={() => {}} />);
    await screen.getByRole('table', { name: 'Currencies' }).getByText('EUR name').click();
    await screen
      .getByRole('complementary', { name: 'Currency Details' })
      .getByRole('button', { name: 'Resync' })
      .click();
    const dialog = screen.getByRole('dialog', { name: 'Resync Rates' });

    await dialog.getByRole('button', { name: 'Resync' }).click();

    await expect.element(dialog.getByRole('alert')).toHaveTextContent('No network connection');
  });
});
