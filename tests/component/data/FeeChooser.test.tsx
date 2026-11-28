import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser } from 'vitest/browser';
import { FeeChooser, RecordChooser } from '../../../src/components/data';
import type { FeeChoice, FeeChooserProps, RecordChoice, RecordChooserProps } from '../../../src/components/data';

const choices: FeeChoice[] = [
  { id: 1, date: '2026-03-30', amount: 5, currency: 'EUR', type: 'Banking', description: 'SWIFT fee' },
  { id: 2, date: '2026-03-30', amount: 12.5, currency: 'EUR', type: 'ATM', description: null },
];

/** A chooser with defaults for every prop the test does not set. */
function chooser(props: Partial<FeeChooserProps> = {}) {
  return (
    <FeeChooser
      title="Add Commission"
      hint="Commissions linked to nothing."
      emptyText="No matching commissions"
      choices={choices}
      onSearch={vi.fn()}
      onAdd={vi.fn(() => Promise.resolve(null))}
      onClose={vi.fn()}
      {...props}
    />
  );
}

describe('FeeChooser', () => {
  it('lists the fees it is given, each with its date, amount, type, and description, and Add is disabled until one is ticked', async () => {
    const screen = await render(chooser());

    const dialog = screen.getByRole('dialog', { name: 'Add Commission' });
    const lines = dialog.getByRole('list', { name: 'Matching fees' }).getByRole('listitem');
    await expect.element(lines.nth(0)).toHaveTextContent('5.00 EURBanking2026-03-30SWIFT fee');
    await expect.element(lines.nth(1)).toHaveTextContent('12.50 EURATM2026-03-30');
    await expect.element(dialog.getByRole('button', { name: 'Add', exact: true })).toBeDisabled();
  });

  it('adds every ticked fee', async () => {
    const onAdd = vi.fn(() => Promise.resolve(null));
    const screen = await render(chooser({ onAdd }));

    await screen.getByRole('checkbox', { name: '2026-03-30 5.00 EUR' }).click();
    await screen.getByRole('checkbox', { name: '2026-03-30 12.50 EUR' }).click();
    await screen.getByRole('button', { name: 'Add', exact: true }).click();

    expect(onAdd).toHaveBeenCalledExactlyOnceWith([1, 2]);
  });

  it('a click anywhere on the card of a fee ticks it, and another one unticks it; a click on the checkbox toggles once', async () => {
    const screen = await render(chooser());
    const first = screen.getByRole('checkbox', { name: '2026-03-30 5.00 EUR' });

    await screen.getByText('SWIFT fee').click();
    await expect.element(first).toBeChecked();
    await screen.getByText('5.00 EUR').click();
    await expect.element(first).not.toBeChecked();
    await first.click();
    await expect.element(first).toBeChecked();
  });

  it('shows why the fees were not added', async () => {
    const screen = await render(chooser({ onAdd: () => Promise.resolve('Not found id=1') }));

    await screen.getByRole('checkbox', { name: '2026-03-30 5.00 EUR' }).click();
    await screen.getByRole('button', { name: 'Add', exact: true }).click();

    await expect.element(screen.getByText('Not found id=1')).toBeVisible();
  });

  it('asks for what is typed in Search, and says so when nothing matches', async () => {
    const onSearch = vi.fn();
    const screen = await render(chooser({ onSearch, choices: [] }));

    await screen.getByRole('textbox', { name: 'Search' }).fill('swift');

    await vi.waitFor(() => expect(onSearch).toHaveBeenCalledExactlyOnceWith('swift'));
    await expect.element(screen.getByText('No matching commissions')).toBeVisible();
  });
});

const records: RecordChoice[] = [
  {
    id: 7,
    label: 'Monobank Black -> Wise USD',
    parts: [
      { date: '2026-03-30', amount: 1000, currency: 'EUR' },
      { date: '2026-04-02', amount: 1080, currency: 'USD' },
    ],
  },
];

const tables = [
  { value: 'incomes', label: 'Incomes' },
  { value: 'transfers', label: 'Transfers' },
] as const;

/** A chooser of records with defaults for every prop the test does not set. */
function recordChooser(props: Partial<RecordChooserProps<'incomes' | 'transfers'>> = {}) {
  return (
    <RecordChooser
      title="Link Transaction"
      fee={{ ...choices[0], caption: 'This commission' }}
      tables={tables}
      table="transfers"
      onTable={vi.fn()}
      choices={records}
      onSearch={vi.fn()}
      onChoose={vi.fn()}
      onClose={vi.fn()}
      {...props}
    />
  );
}

describe('RecordChooser', () => {
  it('shows the fee as a card on top, then Search, then the tables as a toggle, then the records of the chosen one', async () => {
    const screen = await render(recordChooser());

    const dialog = screen.getByRole('dialog', { name: 'Link Transaction' });
    const fee = dialog.getByRole('list', { name: 'This fee' }).getByRole('listitem');
    await expect.element(fee).toHaveTextContent('5.00 EURBanking2026-03-30This commissionSWIFT fee');
    const toggle = dialog.getByRole('group', { name: 'Records' });
    await expect.element(toggle.getByRole('radio', { name: 'Transfers' })).toBeChecked();
    expect(dialog.getByRole('tab').elements()).toHaveLength(0);
    const records = dialog.getByRole('list', { name: 'Matching records' });
    await expect
      .element(records.getByRole('listitem'))
      .toHaveTextContent('Monobank Black -> Wise USD1,000.00 EUR2026-03-301,080.00 USD2026-04-02Link');
    // Top to bottom: the fee, the search, the toggle, the records.
    const tops = [fee, dialog.getByRole('textbox', { name: 'Search' }), toggle, records].map(
      (part) => part.element().getBoundingClientRect().top,
    );
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  });

  it('a toggle asks for its table, Link gives the record, and Search asks for what is typed', async () => {
    const onTable = vi.fn();
    const onChoose = vi.fn();
    const onSearch = vi.fn();
    const screen = await render(recordChooser({ onTable, onChoose, onSearch }));

    await screen.getByRole('radio', { name: 'Incomes' }).click();
    await screen.getByRole('button', { name: 'Link' }).click();
    await screen.getByRole('textbox', { name: 'Search' }).fill('wise');

    expect(onTable).toHaveBeenCalledWith('incomes');
    expect(onChoose).toHaveBeenCalledExactlyOnceWith(records[0]);
    await vi.waitFor(() => expect(onSearch).toHaveBeenCalledExactlyOnceWith('wise'));
  });

  it('while a record is linked, the search, the toggle, and the Link buttons are disabled', async () => {
    const screen = await render(recordChooser({ busy: true }));

    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toBeDisabled();
    await expect.element(screen.getByRole('radio', { name: 'Incomes' })).toBeDisabled();
    await expect.element(screen.getByRole('button', { name: 'Link' })).toBeDisabled();
  });

  it('says so when no record matches', async () => {
    const screen = await render(recordChooser({ choices: [] }));

    await expect.element(screen.getByText('No matching records')).toBeVisible();
  });

  it('the card on top and the search stay in place while the records scroll under them, but not in a low window', async () => {
    const many: RecordChoice[] = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      label: `Shop ${index + 1}`,
      parts: [{ date: '2026-03-10', amount: 100 + index, currency: 'EUR' }],
    }));
    for (const [height, pinned] of [
      [800, true],
      [500, false],
    ] as const) {
      await browser.viewport(1280, height);
      const screen = await render(recordChooser({ tables: undefined, choices: many, feeLabel: 'This refund' }));
      const dialog = screen.getByRole('dialog', { name: 'Link Transaction' });
      const own = dialog.getByRole('list', { name: 'This refund' });
      const items = dialog.getByRole('list', { name: 'Matching records' }).getByRole('listitem');
      await expect.poll(() => items.elements().length).toBe(12);
      const top = own.element().getBoundingClientRect().top;
      // The list starts under the search, not behind it.
      const header = own.element().parentElement as HTMLElement;
      expect(items.first().element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
        header.getBoundingClientRect().bottom,
      );
      items.last().element().scrollIntoView();
      const moved = top - own.element().getBoundingClientRect().top;
      if (pinned) expect(moved).toBe(0);
      else expect(moved).toBeGreaterThan(100);
      await screen.unmount();
    }
    await browser.viewport(414, 896);
  });
});
