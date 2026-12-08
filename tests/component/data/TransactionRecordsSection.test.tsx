import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { TransactionRecordsSection } from '../../../src/components/data';
import type { LinkedRecordItem, TransactionRecordsSectionProps } from '../../../src/components/data';

const records: LinkedRecordItem[] = [
  {
    table: 'incomes',
    id: 4,
    original_amount: 1000,
    adds: 1000,
    description: 'November salary',
    label: 'Salary',
  },
  { table: 'taxes', id: 7, original_amount: 150, adds: -150, description: null, label: 'Income' },
  {
    table: 'transfers',
    id: 2,
    direction: 'outgoing',
    original_amount: 20,
    adds: -20,
    description: null,
    label: 'Savings',
  },
];

function section(props: Partial<TransactionRecordsSectionProps> = {}) {
  return (
    <TransactionRecordsSection
      status="pending"
      amount={800}
      currency="EUR"
      linked={830}
      remainder={-30}
      records={records}
      {...props}
    />
  );
}

describe('TransactionRecordsSection', () => {
  it('Linked Records lists every record with its table, label, and amount, and says how much is linked', async () => {
    const screen = await render(section());

    const region = screen.getByRole('region', { name: 'Linked Records' });
    const lines = [...region.element().querySelectorAll('li')].map((line) => line.textContent);
    expect(lines).toEqual([
      'IncomeSalary1,000.00 EURNovember salary',
      'TaxIncome150.00 EUR',
      'Transfer (outgoing)Savings20.00 EUR',
    ]);
    await expect.element(region.getByText('Linked 830.00 of 800.00 EUR')).toBeVisible();
    await expect.element(region.getByText('-30.00 EUR left')).toBeVisible();

    await screen.rerender(section({ records: [], linked: 0, remainder: 0, status: 'ignored' }));
    await expect.element(region.getByText('Transaction is ignored')).toBeVisible();
  });

  it('a record opens, and offers Edit and Delete only when they are given', async () => {
    const onOpenRecord = vi.fn();
    const onEditRecord = vi.fn();
    const onDeleteRecord = vi.fn();
    const screen = await render(section({ onOpenRecord }));

    await screen.getByRole('button', { name: /Salary/ }).click();
    expect(onOpenRecord).toHaveBeenCalledWith(records[0]);
    expect(screen.getByRole('button', { name: /^Edit/ }).elements()).toHaveLength(0);
    expect(screen.getByRole('button', { name: /^Delete/ }).elements()).toHaveLength(0);

    await screen.rerender(section({ onOpenRecord, onEditRecord, onDeleteRecord }));
    await screen.getByRole('button', { name: 'Edit Tax Income' }).click();
    expect(onEditRecord).toHaveBeenCalledWith(records[1]);
    await screen.getByRole('button', { name: 'Delete Transfer (outgoing) Savings' }).click();
    expect(onDeleteRecord).toHaveBeenCalledWith(records[2]);
  });

  it('a linked record opens by the arrow beside its kind, and shows its description under the label and the amount', async () => {
    const onOpenRecord = vi.fn();
    const screen = await render(section({ onOpenRecord }));

    const card = screen.getByRole('listitem').first();
    const open = card.getByRole('button', { name: 'Open Income Salary' });
    await expect.element(open).toHaveTextContent('Income');
    expect(open.element().querySelector('.lucide-arrow-up-right')).not.toBeNull();
    expect(card.getByRole('button').elements()).toHaveLength(1);
    await open.click();
    expect(onOpenRecord).toHaveBeenCalledWith(records[0]);

    const top = (text: string) => card.getByText(text, { exact: true }).element().getBoundingClientRect();
    expect(top('Salary').top).toBe(top('1,000.00 EUR').top);
    expect(top('November salary').top).toBeGreaterThanOrEqual(top('Salary').bottom);
  });
});
